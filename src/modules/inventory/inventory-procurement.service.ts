import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  InvApprovalStatus,
  InvGrnStatus,
  InvMovementType,
  InvPoDeliveryStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import PDFDocument from 'pdfkit';
import {
  CreateGrnDto,
  CreatePurchaseOrderDto,
  CreatePurchaseRequestDto,
  UpdateGrnDto,
  UpdatePurchaseOrderDto,
  UpdatePurchaseRequestDto,
} from './dto/inventory.dto';
import { InventoryCoreService } from './inventory-core.service';

@Injectable()
export class InventoryProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly core: InventoryCoreService,
  ) {}

  async enrichGrnUsers<T extends { receivedByUserId?: number | null; confirmedByUserId?: number | null }>(row: T): Promise<T & { receivedBy?: unknown; confirmedBy?: unknown }> {
    const ids = Array.from(
      new Set([row.receivedByUserId, row.confirmedByUserId].filter((x): x is number => typeof x === 'number' && x > 0)),
    );
    if (!ids.length) return row as T & { receivedBy?: unknown; confirmedBy?: unknown };
    const users = await this.prisma.appUser.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, email: true },
    });
    const byId = new Map(users.map((u) => [u.userId, u]));
    return {
      ...(row as any),
      receivedBy: row.receivedByUserId ? byId.get(row.receivedByUserId) ?? null : null,
      confirmedBy: row.confirmedByUserId ? byId.get(row.confirmedByUserId) ?? null : null,
    };
  }

  private async enrichPrListWithUsers<
    T extends {
      requestedByUserId?: number | null;
      approvedByUserId?: number | null;
      rejectedByUserId?: number | null;
    },
  >(rows: T[]) {
    const ids = Array.from(
      new Set(
        rows
          .flatMap((row) => [row.requestedByUserId, row.approvedByUserId, row.rejectedByUserId])
          .filter((x): x is number => typeof x === 'number' && x > 0),
      ),
    );
    if (!ids.length) {
      return rows.map((row) => ({
        ...row,
        requestedBy: null,
        approvedBy: null,
        rejectedBy: null,
      }));
    }
    const users = await this.prisma.appUser.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, email: true },
    });
    const byId = new Map(users.map((u) => [u.userId, u]));
    return rows.map((row) => ({
      ...row,
      requestedBy: row.requestedByUserId ? byId.get(row.requestedByUserId) ?? null : null,
      approvedBy: row.approvedByUserId ? byId.get(row.approvedByUserId) ?? null : null,
      rejectedBy: row.rejectedByUserId ? byId.get(row.rejectedByUserId) ?? null : null,
    }));
  }

  private async ensurePoEligibleForGrn(poId: number) {
    const po = await this.getPurchaseOrder(poId);
    if (po.status !== InvApprovalStatus.APPROVED) {
      throw new BadRequestException('Only approved PO can be received in GRN');
    }
    const existingConfirmed = await this.prisma.invGrn.findFirst({
      where: { purchaseOrderId: poId, status: InvGrnStatus.CONFIRMED },
      select: { grnId: true },
    });
    if (existingConfirmed) {
      throw new BadRequestException('GRN already confirmed for this purchase order');
    }
    return po;
  }
  private async computeTentativeUnitPriceMap(itemIds: number[]) {
    const ids = Array.from(new Set(itemIds.filter((x) => Number.isInteger(x) && x > 0)));
    if (!ids.length) return new Map<number, number>();
    const lines = await this.prisma.invPurchaseOrderLine.findMany({
      where: { itemId: { in: ids }, unitPrice: { not: null } },
      orderBy: { createdAt: 'desc' },
      select: { itemId: true, unitPrice: true },
    });
    const map = new Map<number, number>();
    for (const line of lines) {
      if (!map.has(line.itemId) && line.unitPrice !== null) {
        map.set(line.itemId, Number(line.unitPrice));
      }
    }
    return map;
  }

  private withPrTotalTentativeCost<T extends { lines: Array<{ itemId: number; qty: number }> }>(
    pr: T,
    unitPriceMap: Map<number, number>,
  ) {
    const total = pr.lines.reduce((sum, l) => sum + (unitPriceMap.get(l.itemId) ?? 0) * (l.qty ?? 0), 0);
    return { ...pr, totalTentativeCost: total };
  }

  private resolvePoUnitPrice(line: { qty: number; unitPrice?: number; totalPrice?: number }): number | undefined {
    if (typeof line.unitPrice === 'number') return line.unitPrice;
    if (typeof line.totalPrice === 'number' && line.qty > 0) {
      return line.totalPrice / line.qty;
    }
    return undefined;
  }

  private resolveGrnUnitPrice(line: { unitPrice?: number }): number | undefined {
    if (typeof line.unitPrice === 'number') return line.unitPrice;
    return undefined;
  }

  private resolvePoDeliveryStatus(grns: Array<{ status: InvGrnStatus }>): InvPoDeliveryStatus {
    if (!grns.length) return InvPoDeliveryStatus.PENDING;
    if (grns.some((g) => g.status === InvGrnStatus.CONFIRMED)) return InvPoDeliveryStatus.DELIVERED;
    if (grns.some((g) => g.status === InvGrnStatus.DRAFT)) return InvPoDeliveryStatus.IN_TRANSIT;
    return InvPoDeliveryStatus.PENDING;
  }

  private async syncPurchaseOrderDeliveryStatus(
    purchaseOrderId: number | null | undefined,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    if (!purchaseOrderId) return;
    const grns = await client.invGrn.findMany({
      where: { purchaseOrderId },
      select: { status: true },
    });
    await client.invPurchaseOrder.update({
      where: { purchaseOrderId },
      data: { deliveryStatus: this.resolvePoDeliveryStatus(grns) },
    });
  }

  private poHeaderData(dto: {
    taxAmount?: number;
    shippingCost?: number;
    discountAmount?: number;
    expectedDeliveryDate?: string;
    remarks?: string;
  }) {
    return {
      taxAmount: dto.taxAmount ?? undefined,
      shippingCost: dto.shippingCost ?? undefined,
      discountAmount: dto.discountAmount ?? undefined,
      expectedDeliveryDate: dto.expectedDeliveryDate ? new Date(dto.expectedDeliveryDate) : undefined,
      remarks: dto.remarks,
    };
  }

  private async enrichPoWithPrOffice<T extends { purchaseRequest?: { officeId?: number | null } | null }>(row: T): Promise<T> {
    const officeId = row.purchaseRequest?.officeId;
    if (!officeId) return row;
    const office = await this.prisma.office.findUnique({
      where: { officeId },
      select: { officeId: true, officeName: true },
    });
    return {
      ...row,
      purchaseRequest: row.purchaseRequest ? { ...row.purchaseRequest, office } : row.purchaseRequest,
    } as T;
  }

  private async enrichPoListWithPrOffice<T extends { purchaseRequest?: { officeId?: number | null } | null }>(rows: T[]): Promise<T[]> {
    const officeIds = Array.from(
      new Set(
        rows
          .map((x) => x.purchaseRequest?.officeId)
          .filter((x): x is number => typeof x === 'number' && x > 0),
      ),
    );
    if (!officeIds.length) return rows;
    const offices = await this.prisma.office.findMany({
      where: { officeId: { in: officeIds } },
      select: { officeId: true, officeName: true },
    });
    const byId = new Map(offices.map((o) => [o.officeId, o]));
    return rows.map((row) => {
      const officeId = row.purchaseRequest?.officeId;
      if (!officeId || !row.purchaseRequest) return row;
      return {
        ...row,
        purchaseRequest: {
          ...row.purchaseRequest,
          office: byId.get(officeId) ?? null,
        },
      } as T;
    });
  }

  normalizeGrnStoreFromPo<T extends { storeId?: number | null; store?: unknown; purchaseOrder?: { storeId?: number | null; store?: unknown } | null }>(
    row: T,
  ): T {
    if (row.storeId) return row;
    const poStoreId = row.purchaseOrder?.storeId ?? null;
    const poStore = row.purchaseOrder?.store ?? null;
    return {
      ...row,
      storeId: poStoreId,
      store: row.store ?? poStore,
    } as T;
  }

  private grnDetailsInclude = {
    lines: { include: { item: { include: { category: true, subCategory: true } } } },
    store: true,
    office: true,
    purchaseOrder: {
      include: {
        store: true,
        vendor: true,
        purchaseRequest: { include: { store: true } },
        shipToOffice: true,
        shipToStore: true,
      },
    },
  } as const;

  async confirmGrnInTx(
    tx: Prisma.TransactionClient,
    grnId: number,
    userId: number,
    effectiveStoreId: number,
    purchaseOrderId: number | null,
    remarks?: string | null,
  ) {
    const updated = await tx.invGrn.update({
      where: { grnId },
      data: { status: InvGrnStatus.CONFIRMED, confirmedAt: new Date(), confirmedByUserId: userId },
      include: { lines: true },
    });
    await this.core.writeLedgerRows(
      tx,
      updated.lines.map((l) => ({
        movementType: InvMovementType.GRN_IN,
        itemId: l.itemId,
        storeId: effectiveStoreId,
        qtyIn: l.qtyReceived,
        referenceType: 'GRN',
        referenceId: updated.grnId,
        remarks: remarks ?? undefined,
      })),
    );
    await this.syncPurchaseOrderDeliveryStatus(purchaseOrderId, tx);
    return updated.grnId;
  }

  // purchase requests
  async createPurchaseRequest(dto: CreatePurchaseRequestDto, userId: number) {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.invPurchaseRequest.create({
        data: {
          // Temporary unique value; replaced with deterministic PR-<id> right after insert.
          requestNo: `PR-TMP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          storeId: dto.storeId,
          officeId: dto.officeId,
          requestedByUserId: userId,
          lines: {
            create: dto.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, note: null })),
          },
        },
      });

      const requestNo = `PR-${String(created.purchaseRequestId).padStart(6, '0')}`;
      return tx.invPurchaseRequest.update({
        where: { purchaseRequestId: created.purchaseRequestId },
        data: { requestNo },
        include: { lines: true },
      });
    });
  }
  listPurchaseRequests() {
    return this.prisma.invPurchaseRequest
      .findMany({
        orderBy: { purchaseRequestId: 'desc' },
        select: {
          purchaseRequestId: true,
          requestNo: true,
          storeId: true,
          officeId: true,
          status: true,
          requestedByUserId: true,
          approvedByUserId: true,
          rejectedByUserId: true,
          createdAt: true,
          updatedAt: true,
          store: true,
          lines: {
            select: {
              purchaseRequestLineId: true,
              purchaseRequestId: true,
              itemId: true,
              qty: true,
              createdAt: true,
              updatedAt: true,
              item: { include: { category: true, subCategory: true, group: true } },
            },
          },
        },
      })
      .then(async (rows) => {
        const itemIds = rows.flatMap((r) => r.lines.map((l) => l.itemId));
        const unitPriceMap = await this.computeTentativeUnitPriceMap(itemIds);
        const withTotals = rows.map((r) => this.withPrTotalTentativeCost(r, unitPriceMap));
        return this.enrichPrListWithUsers(withTotals);
      });
  }
  async getPurchaseRequest(purchaseRequestId: number) {
    const row = await this.prisma.invPurchaseRequest.findUnique({
      where: { purchaseRequestId },
      select: {
        purchaseRequestId: true,
        requestNo: true,
        storeId: true,
        officeId: true,
        status: true,
        requestedByUserId: true,
        approvedByUserId: true,
        rejectedByUserId: true,
        createdAt: true,
        updatedAt: true,
        store: true,
        lines: {
          select: {
            purchaseRequestLineId: true,
            purchaseRequestId: true,
            itemId: true,
            qty: true,
            createdAt: true,
            updatedAt: true,
            item: { include: { category: true, subCategory: true, group: true } },
          },
        },
      },
    });
    if (!row) throw new NotFoundException(`Purchase request ${purchaseRequestId} not found`);
    const unitPriceMap = await this.computeTentativeUnitPriceMap(row.lines.map((l) => l.itemId));
    const withTotal = this.withPrTotalTentativeCost(row, unitPriceMap);
    const [enriched] = await this.enrichPrListWithUsers([withTotal]);
    return enriched;
  }
  async updatePurchaseRequest(purchaseRequestId: number, dto: UpdatePurchaseRequestDto) {
    await this.getPurchaseRequest(purchaseRequestId);
    return this.prisma.$transaction(async (tx) => {
      await tx.invPurchaseRequest.update({
        where: { purchaseRequestId },
        data: { storeId: dto.storeId, officeId: dto.officeId },
      });
      if (dto.lines?.length) {
        await tx.invPurchaseRequestLine.deleteMany({ where: { purchaseRequestId } });
        await tx.invPurchaseRequestLine.createMany({
          data: dto.lines.map((l) => ({ purchaseRequestId, itemId: l.itemId, qty: l.qty, note: null })),
        });
      }
      const updated = await tx.invPurchaseRequest.findUnique({
        where: { purchaseRequestId },
        select: {
          purchaseRequestId: true,
          requestNo: true,
          storeId: true,
          officeId: true,
          status: true,
          requestedByUserId: true,
          approvedByUserId: true,
          rejectedByUserId: true,
          createdAt: true,
          updatedAt: true,
          store: true,
          lines: {
            select: {
              purchaseRequestLineId: true,
              purchaseRequestId: true,
              itemId: true,
              qty: true,
              createdAt: true,
              updatedAt: true,
              item: { include: { category: true, subCategory: true, group: true } },
            },
          },
        },
      });
      if (!updated) return updated;
      const unitPriceMap = await this.computeTentativeUnitPriceMap(updated.lines.map((l) => l.itemId));
      const withTotal = this.withPrTotalTentativeCost(updated, unitPriceMap);
      const [enriched] = await this.enrichPrListWithUsers([withTotal]);
      return enriched;
    });
  }
  async deletePurchaseRequest(purchaseRequestId: number) {
    await this.getPurchaseRequest(purchaseRequestId);
    return this.prisma.invPurchaseRequest.delete({ where: { purchaseRequestId } });
  }
  async approvePurchaseRequest(purchaseRequestId: number, userId: number) {
    await this.getPurchaseRequest(purchaseRequestId);
    return this.prisma.invPurchaseRequest.update({
      where: { purchaseRequestId },
      data: { status: InvApprovalStatus.APPROVED, approvedAt: new Date(), approvedByUserId: userId },
    });
  }
  async rejectPurchaseRequest(purchaseRequestId: number, userId: number, reason?: string) {
    await this.getPurchaseRequest(purchaseRequestId);
    return this.prisma.invPurchaseRequest.update({
      where: { purchaseRequestId },
      data: {
        status: InvApprovalStatus.REJECTED,
        rejectedAt: new Date(),
        rejectedByUserId: userId,
        rejectionReason: reason,
      },
    });
  }

  // purchase orders
  async createPurchaseOrder(dto: CreatePurchaseOrderDto, userId: number) {
    if (!dto.purchaseRequestId) {
      throw new BadRequestException('purchaseRequestId is required');
    }
    const pr = await this.getPurchaseRequest(dto.purchaseRequestId);
    if (pr.status !== InvApprovalStatus.APPROVED) {
      throw new BadRequestException('Only approved purchase requests can be converted into PO');
    }
    if (!pr.storeId) {
      throw new BadRequestException('Selected purchase request has no store assigned');
    }
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.invPurchaseOrder.findFirst({
        where: { purchaseRequestId: dto.purchaseRequestId },
        select: { purchaseOrderId: true },
      });
      if (existing) {
        throw new BadRequestException('A purchase order already exists for this purchase request');
      }

      const poNo = await this.core.nextCode('PO', 'po');
      const created = await tx.invPurchaseOrder.create({
        data: {
          poNo,
          purchaseRequestId: dto.purchaseRequestId,
          vendorId: dto.vendorId ?? null,
          storeId: pr.storeId,
          shipToOfficeId: dto.shipToOfficeId ?? null,
          shipToStoreId: dto.shipToStoreId ?? null,
          ...this.poHeaderData(dto),
          orderedByUserId: userId,
          status: dto.status ? (dto.status as InvApprovalStatus) : InvApprovalStatus.DRAFT,
          approvedAt: dto.status === 'APPROVED' ? new Date() : null,
          approvedByUserId: dto.status === 'APPROVED' ? userId : null,
          rejectedAt: dto.status === 'REJECTED' ? new Date() : null,
          rejectedByUserId: dto.status === 'REJECTED' ? userId : null,
          rejectionReason: dto.status === 'REJECTED' ? (dto.rejectionReason ?? dto.remarks ?? null) : null,
          lines: {
            create: dto.lines.map((l) => ({
              itemId: l.itemId,
              qty: l.qty,
              unitPrice: this.resolvePoUnitPrice(l),
              note: l.note,
            })),
          },
        },
        include: {
          lines: true,
          vendor: true,
          store: true,
          purchaseRequest: { include: { store: true } },
          shipToOffice: true,
          shipToStore: true,
        },
      });
      return created;
    }).then((row) => this.enrichPoWithPrOffice(row));
  }
  async listPurchaseOrders() {
    const rows = await this.prisma.invPurchaseOrder.findMany({
      include: {
        lines: true,
        vendor: true,
        store: true,
        purchaseRequest: { include: { store: true } },
        shipToOffice: true,
        shipToStore: true,
      },
      orderBy: { purchaseOrderId: 'desc' },
    });
    return this.enrichPoListWithPrOffice(rows);
  }
  async getPurchaseOrder(purchaseOrderId: number) {
    const row = await this.prisma.invPurchaseOrder.findUnique({
      where: { purchaseOrderId },
      include: {
        lines: true,
        vendor: true,
        store: true,
        purchaseRequest: { include: { store: true } },
        shipToOffice: true,
        shipToStore: true,
      },
    });
    if (!row) throw new NotFoundException(`Purchase order ${purchaseOrderId} not found`);
    return this.enrichPoWithPrOffice(row);
  }
  async updatePurchaseOrder(purchaseOrderId: number, dto: UpdatePurchaseOrderDto) {
    await this.getPurchaseOrder(purchaseOrderId);
    if (!dto.purchaseRequestId) {
      throw new BadRequestException('purchaseRequestId is required');
    }
    if (!dto.vendorId) {
      throw new BadRequestException('vendorId is required');
    }
    const pr = await this.getPurchaseRequest(dto.purchaseRequestId);
    if (pr.status !== InvApprovalStatus.APPROVED) {
      throw new BadRequestException('Only approved purchase requests can be converted into PO');
    }
    if (!pr.storeId) {
      throw new BadRequestException('Selected purchase request has no store assigned');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.invPurchaseOrder.update({
        where: { purchaseOrderId },
        data: {
          purchaseRequestId: dto.purchaseRequestId,
          vendorId: dto.vendorId,
          storeId: pr.storeId,
          ...this.poHeaderData(dto),
        },
      });
      if (dto.lines?.length) {
        await tx.invPurchaseOrderLine.deleteMany({ where: { purchaseOrderId } });
        await tx.invPurchaseOrderLine.createMany({
          data: dto.lines.map((l) => ({
            purchaseOrderId,
            itemId: l.itemId,
            qty: l.qty,
            unitPrice: this.resolvePoUnitPrice(l),
            note: l.note,
          })),
        });
      }
      return tx.invPurchaseOrder.findUnique({
        where: { purchaseOrderId },
        include: { lines: true, vendor: true, store: true, purchaseRequest: { include: { store: true } } },
      });
    }).then((row) => (row ? this.enrichPoWithPrOffice(row) : row));
  }
  async deletePurchaseOrder(purchaseOrderId: number) {
    await this.getPurchaseOrder(purchaseOrderId);
    return this.prisma.invPurchaseOrder.delete({ where: { purchaseOrderId } });
  }
  async approvePurchaseOrder(purchaseOrderId: number, userId: number, shipToOfficeId?: number, shipToStoreId?: number) {
    await this.getPurchaseOrder(purchaseOrderId);
    const row = await this.prisma.invPurchaseOrder.update({
      where: { purchaseOrderId },
      data: {
        status: InvApprovalStatus.APPROVED,
        approvedAt: new Date(),
        approvedByUserId: userId,
        shipToOfficeId: shipToOfficeId ?? undefined,
        shipToStoreId: shipToStoreId ?? undefined,
      },
      include: {
        lines: true,
        vendor: true,
        store: true,
        purchaseRequest: { include: { store: true } },
        shipToOffice: true,
        shipToStore: true,
      },
    });
    return this.enrichPoWithPrOffice(row);
  }
  async rejectPurchaseOrder(
    purchaseOrderId: number,
    userId: number,
    reason?: string,
    shipToOfficeId?: number,
    shipToStoreId?: number,
  ) {
    await this.getPurchaseOrder(purchaseOrderId);
    const row = await this.prisma.invPurchaseOrder.update({
      where: { purchaseOrderId },
      data: {
        status: InvApprovalStatus.REJECTED,
        rejectedAt: new Date(),
        rejectedByUserId: userId,
        rejectionReason: reason,
        shipToOfficeId: shipToOfficeId ?? undefined,
        shipToStoreId: shipToStoreId ?? undefined,
      },
      include: {
        lines: true,
        vendor: true,
        store: true,
        purchaseRequest: { include: { store: true } },
        shipToOffice: true,
        shipToStore: true,
      },
    });
    return this.enrichPoWithPrOffice(row);
  }

  private resolvePoLineFinancials(line: {
    qty: number;
    unitPrice: Prisma.Decimal | null;
    item?: {
      amount: Prisma.Decimal | null;
      taxAmount: Prisma.Decimal | null;
      totalAmount: Prisma.Decimal | null;
    } | null;
  }) {
    const unitPrice =
      line.unitPrice != null
        ? Number(line.unitPrice)
        : line.item?.amount != null
          ? Number(line.item.amount)
          : 0;
    const taxAmount = line.item?.taxAmount != null ? Number(line.item.taxAmount) : 0;
    const perUnitTotal =
      line.item?.totalAmount != null ? Number(line.item.totalAmount) : unitPrice + taxAmount;
    return {
      unitPrice,
      taxAmount,
      lineTotal: perUnitTotal,
    };
  }

  private drawPoPdfTableRow(
    doc: PDFKit.PDFDocument,
    rowY: number,
    cells: Array<{ text: string; x: number; width: number }>,
  ) {
    let maxHeight = 12;
    for (const cell of cells) {
      const h = doc.heightOfString(cell.text, { width: cell.width });
      if (h > maxHeight) maxHeight = h;
    }
    for (const cell of cells) {
      doc.text(cell.text, cell.x, rowY, { width: cell.width });
    }
    doc.y = rowY + maxHeight + 8;
  }

  async generatePurchaseOrderPdf(purchaseOrderId: number): Promise<{ filename: string; buffer: Buffer }> {
    const po = await this.prisma.invPurchaseOrder.findUnique({
      where: { purchaseOrderId },
      include: {
        lines: { include: { item: true } },
        vendor: true,
        store: true,
        purchaseRequest: true,
        shipToOffice: true,
        shipToStore: true,
      },
    });
    if (!po) throw new NotFoundException(`Purchase order ${purchaseOrderId} not found`);

    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(Buffer.from(c)));
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    doc.fontSize(18).text('Purchase Order', { align: 'center' });
    doc.moveDown();

    doc.fontSize(11);
    doc.text(`PO No: ${po.poNo}`);
    doc.text(`Status: ${po.status}`);
    if (po.purchaseRequest?.requestNo) doc.text(`PR No: ${po.purchaseRequest.requestNo}`);
    if (po.vendor?.vendorName) doc.text(`Vendor: ${po.vendor.vendorName}`);
    doc.text(`Created: ${po.createdAt.toISOString().slice(0, 10)}`);
    doc.moveDown(0.5);

    const shipToParts = [
      po.shipToOffice?.officeName ? `Office: ${po.shipToOffice.officeName}` : null,
      po.shipToStore?.storeName ? `Store: ${po.shipToStore.storeName}` : null,
    ].filter(Boolean);
    doc.text(`Ship To: ${shipToParts.length ? shipToParts.join(' | ') : '-'}`);
    doc.moveDown();

    const columns = [
      { label: 'Item', x: 40, width: 120 },
      { label: 'SKU', x: 165, width: 95 },
      { label: 'UOM', x: 265, width: 35 },
      { label: 'Qty', x: 305, width: 30 },
      { label: 'Unit Price', x: 340, width: 55 },
      { label: 'Tax', x: 400, width: 45 },
      { label: 'Total', x: 450, width: 55 },
    ] as const;

    const headerY = doc.y;
    doc.fontSize(10);
    for (const col of columns) {
      doc.text(col.label, col.x, headerY, { width: col.width });
    }
    doc.y = headerY + 16;
    doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
    doc.y += 8;

    let grandTotal = 0;
    for (const line of po.lines) {
      const { unitPrice, taxAmount, lineTotal } = this.resolvePoLineFinancials(line);
      grandTotal += lineTotal;

      this.drawPoPdfTableRow(doc, doc.y, [
        { text: line.item?.itemName ?? `Item ${line.itemId}`, x: columns[0].x, width: columns[0].width },
        { text: line.item?.sku ?? '-', x: columns[1].x, width: columns[1].width },
        { text: line.item?.uom ?? '-', x: columns[2].x, width: columns[2].width },
        { text: String(line.qty), x: columns[3].x, width: columns[3].width },
        { text: unitPrice ? unitPrice.toFixed(2) : '-', x: columns[4].x, width: columns[4].width },
        { text: taxAmount ? taxAmount.toFixed(2) : '-', x: columns[5].x, width: columns[5].width },
        { text: lineTotal ? lineTotal.toFixed(2) : '-', x: columns[6].x, width: columns[6].width },
      ]);
    }

    doc.moveDown(0.5);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
    doc.moveDown(0.5);
    doc.fontSize(12).text(`Grand Total: ${grandTotal.toFixed(2)}`, { align: 'right' });

    doc.end();
    const buffer = await done;
    return { filename: `${po.poNo}.pdf`, buffer };
  }

  // GRN
  async createGrn(dto: CreateGrnDto, userId: number) {
    if (!dto.purchaseOrderId) {
      throw new BadRequestException('purchaseOrderId is required');
    }
    const purchaseOrderId = dto.purchaseOrderId;
    const po = await this.ensurePoEligibleForGrn(purchaseOrderId);
    const storeId = po.storeId;
    if (!storeId) {
      throw new BadRequestException('Selected purchase order has no store assigned');
    }
    return this.prisma.$transaction(async (tx) => {
      const grnNo = await this.core.nextCodeInTx(tx, 'GRN', 'grn');
      const created = await tx.invGrn.create({
        data: {
          grnNo,
          purchaseOrderId,
          storeId,
          officeId: dto.officeId ?? po.shipToOfficeId ?? po.purchaseRequest?.officeId ?? null,
          invoicePeriodDays: dto.invoicePeriodDays ?? null,
          remarks: dto.remarks,
          receivedByUserId: userId,
          lines: { create: dto.lines.map((l) => ({
            itemId: l.itemId,
            qtyReceived: l.qty,
            unitPrice: this.resolveGrnUnitPrice(l),
            note: l.note,
          })) },
        },
        include: { lines: true },
      });
      await this.confirmGrnInTx(
        tx,
        created.grnId,
        userId,
        storeId,
        purchaseOrderId,
        dto.remarks,
      );
      return tx.invGrn.findUnique({
        where: { grnId: created.grnId },
        include: this.grnDetailsInclude,
      });
    }).then(async (row) => (row ? this.enrichGrnUsers(this.normalizeGrnStoreFromPo(row)) : row));
  }
  async listGrn() {
    const rows = await this.prisma.invGrn.findMany({
      include: this.grnDetailsInclude,
      orderBy: { grnId: 'desc' },
    });
    const normalized = rows.map((row) => this.normalizeGrnStoreFromPo(row));
    return Promise.all(normalized.map((r) => this.enrichGrnUsers(r)));
  }
  async getGrn(grnId: number) {
    const row = await this.prisma.invGrn.findUnique({
      where: { grnId },
      include: this.grnDetailsInclude,
    });
    if (!row) throw new NotFoundException(`GRN ${grnId} not found`);
    return this.enrichGrnUsers(this.normalizeGrnStoreFromPo(row));
  }
  async updateGrn(grnId: number, dto: UpdateGrnDto) {
    const current = await this.getGrn(grnId);
    if (current.status === InvGrnStatus.CONFIRMED) {
      throw new BadRequestException('Confirmed GRN cannot be edited');
    }
    if (!dto.purchaseOrderId) {
      throw new BadRequestException('purchaseOrderId is required');
    }
    const previousPoId = current.purchaseOrderId ?? null;
    const po = await this.ensurePoEligibleForGrn(dto.purchaseOrderId);
    if (!po.storeId) {
      throw new BadRequestException('Selected purchase order has no store assigned');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.invGrn.update({
        where: { grnId },
        data: {
          purchaseOrderId: dto.purchaseOrderId,
          storeId: po.storeId,
          officeId: dto.officeId ?? po.shipToOfficeId ?? po.purchaseRequest?.officeId ?? null,
          invoicePeriodDays: dto.invoicePeriodDays ?? null,
          remarks: dto.remarks,
        },
      });
      if (dto.lines?.length) {
        await tx.invGrnLine.deleteMany({ where: { grnId } });
        await tx.invGrnLine.createMany({
          data: dto.lines.map((l) => ({
            grnId,
            itemId: l.itemId,
            qtyReceived: l.qty,
            unitPrice: this.resolveGrnUnitPrice(l),
            note: l.note,
          })),
        });
      }
      return tx.invGrn.findUnique({
        where: { grnId },
        include: this.grnDetailsInclude,
      });
    }).then(async (row) => {
      if (!row) return row;
      await this.syncPurchaseOrderDeliveryStatus(row.purchaseOrderId);
      if (previousPoId && previousPoId !== row.purchaseOrderId) {
        await this.syncPurchaseOrderDeliveryStatus(previousPoId);
      }
      return this.enrichGrnUsers(this.normalizeGrnStoreFromPo(row));
    });
  }
  async deleteGrn(grnId: number) {
    const current = await this.getGrn(grnId);
    if (current.status === InvGrnStatus.CONFIRMED) {
      throw new BadRequestException('Confirmed GRN cannot be deleted');
    }
    const purchaseOrderId = current.purchaseOrderId ?? null;
    await this.prisma.invGrn.delete({ where: { grnId } });
    await this.syncPurchaseOrderDeliveryStatus(purchaseOrderId);
    return { grnId };
  }
  async confirmGrn(grnId: number, userId: number) {
    const current = await this.getGrn(grnId);
    if (current.status === InvGrnStatus.CONFIRMED) return current;
    const effectiveStoreId = current.storeId ?? current.purchaseOrder?.storeId;
    if (!effectiveStoreId) throw new BadRequestException('GRN store is required before confirmation');
    const purchaseOrderId = current.purchaseOrderId ?? null;

    const result = await this.prisma.$transaction(async (tx) => {
      return this.confirmGrnInTx(
        tx,
        grnId,
        userId,
        effectiveStoreId,
        purchaseOrderId,
        current.remarks,
      );
    });
    return this.getGrn(result);
  }
  getGrnByPurchaseOrder(poId: number) {
    return this.prisma.invGrn.findMany({ where: { purchaseOrderId: poId }, include: { lines: true } });
  }

  async prefillGrnByPurchaseOrder(poId: number) {
    const po = await this.ensurePoEligibleForGrn(poId);
    const poLines = await this.prisma.invPurchaseOrderLine.findMany({
      where: { purchaseOrderId: poId },
      include: { item: { include: { category: true, subCategory: true, group: true } } },
      orderBy: { purchaseOrderLineId: 'asc' },
    });
    return {
      purchaseOrder: po,
      lines: poLines.map((l) => ({
        itemId: l.itemId,
        qty: l.qty,
        unitPrice: l.unitPrice ? Number(l.unitPrice) : null,
        item: l.item,
      })),
    };
  }
}
