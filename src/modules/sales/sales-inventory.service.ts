import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { InventoryService } from '../inventory/inventory.service';

type IssueSaleKitParams = {
  saleId: number;
  saleCode: string;
  storeId: number;
  userId: number;
  deviceImei: string;
  simId?: number | null;
  accessory1Id?: number | null;
  accessory2Id?: number | null;
  accessory3Id?: number | null;
  assignedTechnicianUserId?: number | null;
  existingIssuanceId?: number | null;
};

@Injectable()
export class SalesInventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
  ) {}

  private normalizeImei(imei: string) {
    const digits = imei.replace(/\D/g, '');
    if (!/^\d{15}$/.test(digits)) {
      throw new BadRequestException('Device IMEI must be exactly 15 digits');
    }
    return digits;
  }

  private async resolveDeviceItem(tx: Prisma.TransactionClient, imei: string) {
    const normalized = this.normalizeImei(imei);
    const skuCandidates = [`IMEI-${normalized}`, normalized];
    const item = await tx.invItem.findFirst({
      where: { sku: { in: skuCandidates }, isActive: true },
    });
    if (!item) {
      throw new BadRequestException(
        `No inventory item found for device IMEI ${normalized}. Expected SKU ${skuCandidates[0]}.`,
      );
    }
    return item;
  }

  private async resolveLinkedInvItem(
    tx: Prisma.TransactionClient,
    invItemId: number | null | undefined,
    label: string,
  ) {
    if (!invItemId) return null;
    const item = await tx.invItem.findFirst({
      where: { itemId: invItemId, isActive: true },
    });
    if (!item) {
      throw new BadRequestException(`No active inventory item linked for ${label} (itemId ${invItemId})`);
    }
    return item;
  }

  private async resolveCatalogItem(
    tx: Prisma.TransactionClient,
    label: string,
    lookup: () => Promise<{ accessoryName?: string; simName?: string; invItemId?: number | null } | null>,
    nameField: 'accessoryName' | 'simName',
  ) {
    const row = await lookup();
    if (!row) return null;

    const linked = await this.resolveLinkedInvItem(tx, row.invItemId, label);
    if (linked) return linked;

    const name = row[nameField];
    if (!name) return null;

    const keyword = name.split('(')[0]?.trim() || name;
    const item = await tx.invItem.findFirst({
      where: {
        isActive: true,
        OR: [
          { itemName: { contains: keyword, mode: 'insensitive' } },
          { itemName: { contains: name, mode: 'insensitive' } },
        ],
      },
      orderBy: { itemId: 'asc' },
    });
    if (!item) {
      throw new BadRequestException(`No inventory item mapped for ${label}: ${name}`);
    }
    return item;
  }

  private async resolveIssuanceLines(
    tx: Prisma.TransactionClient,
    params: IssueSaleKitParams,
  ) {
    const lines: Array<{ itemId: number; qty: number; note?: string }> = [];
    const seen = new Set<number>();

    const addLine = (itemId: number, note: string) => {
      if (seen.has(itemId)) return;
      seen.add(itemId);
      lines.push({ itemId, qty: 1, note });
    };

    const deviceItem = await this.resolveDeviceItem(tx, params.deviceImei);
    addLine(deviceItem.itemId, `Device IMEI ${params.deviceImei}`);

    if (params.simId) {
      const simItem = await this.resolveCatalogItem(
        tx,
        'SIM',
        () => tx.sim.findUnique({ where: { simId: params.simId! } }),
        'simName',
      );
      if (simItem) addLine(simItem.itemId, 'SIM');
    }

    for (const [label, accessoryId] of [
      ['Accessory 1', params.accessory1Id],
      ['Accessory 2', params.accessory2Id],
      ['Accessory 3', params.accessory3Id],
    ] as const) {
      if (!accessoryId) continue;
      const accessoryItem = await this.resolveCatalogItem(
        tx,
        label,
        () => tx.accessory.findUnique({ where: { accessoryId } }),
        'accessoryName',
      );
      if (accessoryItem) addLine(accessoryItem.itemId, label);
    }

    return lines;
  }

  async issueSaleKitInTx(tx: Prisma.TransactionClient, params: IssueSaleKitParams) {
    if (params.existingIssuanceId) {
      return { issuanceId: params.existingIssuanceId, skipped: true as const };
    }

    const existingBySale = await tx.invIssuance.findUnique({ where: { saleId: params.saleId } });
    if (existingBySale) {
      return { issuanceId: existingBySale.issuanceId, skipped: true as const };
    }

    const lines = await this.resolveIssuanceLines(tx, params);
    if (!lines.length) {
      throw new BadRequestException('No inventory lines resolved for this sale assignment');
    }

    for (const line of lines) {
      await this.inventory.ensureStockInTx(tx, line.itemId, params.storeId, line.qty);
    }

    let issuedTo: string | undefined;
    if (params.assignedTechnicianUserId) {
      const tech = await tx.appUser.findUnique({
        where: { userId: params.assignedTechnicianUserId },
        select: { email: true },
      });
      issuedTo = tech?.email ?? `Technician #${params.assignedTechnicianUserId}`;
    }

    const created = await this.inventory.createIssuanceInTx(tx, {
      storeId: params.storeId,
      saleId: params.saleId,
      sourceReference: params.saleCode,
      issuedTo,
      remarks: `Auto-issued for sale ${params.saleCode}`,
      lines,
      userId: params.userId,
    });

    return { issuanceId: created.issuanceId, issuanceNo: created.issuanceNo, skipped: false as const };
  }

  async reverseSaleIssuanceInTx(
    tx: Prisma.TransactionClient,
    saleId: number,
    referenceType: string,
    remarks?: string,
  ) {
    const issuance = await tx.invIssuance.findUnique({ where: { saleId } });
    if (!issuance) return { reversed: false as const };

    await this.inventory.reverseIssuanceInTx(tx, issuance.issuanceId, {
      referenceType,
      referenceId: saleId,
      remarks,
      allowSaleLinked: true,
    });
    return { reversed: true as const, issuanceId: issuance.issuanceId };
  }

  async resolveStoreIdForZone(
    tx: Prisma.TransactionClient,
    zoneId?: number | null,
    explicitStoreId?: number | null,
  ) {
    if (explicitStoreId) return explicitStoreId;
    if (zoneId) {
      const zone = await tx.zone.findUnique({
        where: { zoneId },
        select: { officeId: true },
      });
      if (zone?.officeId) {
        const store = await tx.invStore.findFirst({
          where: { officeId: zone.officeId, isActive: true },
          orderBy: { storeId: 'asc' },
        });
        if (store) return store.storeId;
      }
    }
    return this.resolveDefaultStoreId();
  }

  async resolveDefaultStoreId() {
    const store = await this.prisma.invStore.findFirst({
      where: { isActive: true },
      orderBy: { storeId: 'asc' },
    });
    if (!store) {
      throw new BadRequestException('No active inventory store configured');
    }
    return store.storeId;
  }
}
