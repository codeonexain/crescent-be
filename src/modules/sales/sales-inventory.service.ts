import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { InventoryService } from '../inventory/inventory.service';
import {
  IssueSaleKitParams,
  IssueSaleKitResult,
  ReverseSaleIssuanceResult,
} from './sales-inventory.types';

/**
 * Sole sales↔inventory stock mutation surface.
 * Sales must only call issueSaleKitInTx / reverseSaleIssuanceInTx (not ledger helpers directly).
 */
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

  private async requireLinkedInvItem(
    tx: Prisma.TransactionClient,
    invItemId: number | null | undefined,
    label: string,
  ) {
    if (!invItemId) {
      throw new BadRequestException(
        `${label} has no linked inventory item (invItemId). Link an InvItem on the catalog record before issuing.`,
      );
    }
    const item = await tx.invItem.findFirst({
      where: { itemId: invItemId, isActive: true },
    });
    if (!item) {
      throw new BadRequestException(`No active inventory item linked for ${label} (itemId ${invItemId})`);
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
      const sim = await tx.sim.findUnique({ where: { simId: params.simId } });
      if (!sim) throw new BadRequestException(`SIM ${params.simId} not found`);
      const simItem = await this.requireLinkedInvItem(tx, sim.invItemId, `SIM "${sim.simName}"`);
      addLine(simItem.itemId, 'SIM');
    }

    for (const [label, accessoryId] of [
      ['Accessory 1', params.accessory1Id],
      ['Accessory 2', params.accessory2Id],
      ['Accessory 3', params.accessory3Id],
    ] as const) {
      if (!accessoryId) continue;
      const accessory = await tx.accessory.findUnique({ where: { accessoryId } });
      if (!accessory) throw new BadRequestException(`${label} (${accessoryId}) not found`);
      const accessoryItem = await this.requireLinkedInvItem(
        tx,
        accessory.invItemId,
        `${label} "${accessory.accessoryName}"`,
      );
      addLine(accessoryItem.itemId, label);
    }

    return lines;
  }

  async issueSaleKitInTx(
    tx: Prisma.TransactionClient,
    params: IssueSaleKitParams,
  ): Promise<IssueSaleKitResult> {
    if (params.existingIssuanceId) {
      return { issuanceId: params.existingIssuanceId, skipped: true };
    }

    const existingBySale = await tx.invIssuance.findUnique({ where: { saleId: params.saleId } });
    if (existingBySale) {
      return { issuanceId: existingBySale.issuanceId, skipped: true };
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

    return { issuanceId: created.issuanceId, issuanceNo: created.issuanceNo, skipped: false };
  }

  async reverseSaleIssuanceInTx(
    tx: Prisma.TransactionClient,
    saleId: number,
    referenceType: string,
    remarks?: string,
  ): Promise<ReverseSaleIssuanceResult> {
    const issuance = await tx.invIssuance.findUnique({ where: { saleId } });
    if (!issuance) return { reversed: false };

    await this.inventory.reverseIssuanceInTx(tx, issuance.issuanceId, {
      referenceType,
      referenceId: saleId,
      remarks,
      allowSaleLinked: true,
    });
    return { reversed: true, issuanceId: issuance.issuanceId };
  }

  /**
   * Resolve warehouse for a zone. Never falls back to a global "first store".
   * Explicit storeId is accepted only when it belongs to the zone's office.
   */
  async resolveStoreIdForZone(
    tx: Prisma.TransactionClient,
    zoneId?: number | null,
    explicitStoreId?: number | null,
  ): Promise<number> {
    if (!zoneId) {
      throw new BadRequestException(
        'Zone is required to resolve an inventory store for sale issuance',
      );
    }

    const zone = await tx.zone.findUnique({
      where: { zoneId },
      select: { officeId: true, zoneName: true },
    });
    if (!zone?.officeId) {
      throw new BadRequestException(
        `Zone ${zoneId} has no office assigned; cannot resolve inventory store`,
      );
    }

    if (explicitStoreId) {
      const store = await tx.invStore.findUnique({
        where: { storeId: explicitStoreId },
        select: { storeId: true, officeId: true, isActive: true, storeName: true },
      });
      if (!store || !store.isActive) {
        throw new BadRequestException(`Store ${explicitStoreId} not found or inactive`);
      }
      if (store.officeId !== zone.officeId) {
        throw new BadRequestException(
          `Store "${store.storeName}" does not belong to the office of zone "${zone.zoneName ?? zoneId}"`,
        );
      }
      return store.storeId;
    }

    const store = await tx.invStore.findFirst({
      where: { officeId: zone.officeId, isActive: true },
      orderBy: { storeId: 'asc' },
    });
    if (!store) {
      throw new BadRequestException(
        `No active inventory store linked to office ${zone.officeId} for this zone. Assign an office on a store before issuing.`,
      );
    }
    return store.storeId;
  }
}
