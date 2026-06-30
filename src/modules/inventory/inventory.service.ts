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
  CreateCategoryDto,
  CreateSubCategoryDto,
  CreateGrnDto,
  CreateGroupDto,
  CreateIssuanceDto,
  CreateItemDto,
  CreatePurchaseOrderDto,
  CreatePurchaseRequestDto,
  CreateReturnDto,
  CreateStoreDto,
  CreateTransferDto,
  CreateInventoryVendorDto,
  ItemWorkflowSummaryQueryDto,
  InventoryCardQueryDto,
  ReportQueryDto,
  UpdateCategoryDto,
  UpdateSubCategoryDto,
  UpdateGrnDto,
  UpdateGroupDto,
  UpdateIssuanceDto,
  UpdateItemDto,
  UpdatePurchaseOrderDto,
  UpdatePurchaseRequestDto,
  UpdateReturnDto,
  UpdateStoreDto,
  UpdateTransferDto,
  UpdateInventoryVendorDto,
} from './dto/inventory.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  private async enrichGrnUsers<T extends { receivedByUserId?: number | null; confirmedByUserId?: number | null }>(row: T): Promise<T & { receivedBy?: unknown; confirmedBy?: unknown }> {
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

  private async buildItemWorkflowStatusMap(
    itemIds: number[],
    createdAtFilter?: { gte?: Date; lte?: Date },
  ) {
    const ids = Array.from(new Set(itemIds.filter((id) => Number.isInteger(id) && id > 0)));
    if (!ids.length) return new Map<number, string>();

    const [prLines, poLines, grnLines, issuanceLines] = await Promise.all([
      this.prisma.invPurchaseRequestLine.groupBy({ by: ['itemId'], where: { itemId: { in: ids }, createdAt: createdAtFilter } }),
      this.prisma.invPurchaseOrderLine.groupBy({ by: ['itemId'], where: { itemId: { in: ids }, createdAt: createdAtFilter } }),
      this.prisma.invGrnLine.groupBy({ by: ['itemId'], where: { itemId: { in: ids }, createdAt: createdAtFilter } }),
      this.prisma.invIssuanceLine.groupBy({ by: ['itemId'], where: { itemId: { in: ids }, createdAt: createdAtFilter } }),
    ]);

    const hasPr = new Set(prLines.map((x) => x.itemId));
    const hasPo = new Set(poLines.map((x) => x.itemId));
    const hasGrn = new Set(grnLines.map((x) => x.itemId));
    const hasIssuance = new Set(issuanceLines.map((x) => x.itemId));

    const map = new Map<number, string>();
    for (const itemId of ids) {
      if (hasIssuance.has(itemId)) map.set(itemId, 'ISSUANCE_MADE');
      else if (hasGrn.has(itemId)) map.set(itemId, 'GRN_MADE');
      else if (hasPo.has(itemId)) map.set(itemId, 'ORDER_MADE');
      else if (hasPr.has(itemId)) map.set(itemId, 'REQUEST_RECEIVED');
      else map.set(itemId, 'NONE');
    }
    return map;
  }

  private withItemStatus<T extends { itemId: number }>(item: T, statusMap: Map<number, string>) {
    return {
      ...item,
      status: statusMap.get(item.itemId) ?? 'NONE',
    };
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

  private normalizeGrnStoreFromPo<T extends { storeId?: number | null; store?: unknown; purchaseOrder?: { storeId?: number | null; store?: unknown } | null }>(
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

  private async confirmGrnInTx(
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
    await this.writeLedgerRows(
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

  private parseSequentialCodeSuffix(code: string, prefix: string): number {
    if (!code) return 0;
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = code.match(new RegExp(`^${escaped}-(\\d+)$`));
    return match ? Number.parseInt(match[1], 10) : 0;
  }

  private async nextCodeInTx(
    tx: Prisma.TransactionClient,
    prefix: string,
    model: 'pr' | 'po' | 'grn' | 'iss' | 'ret' | 'trf',
  ) {
    const latestMap = {
      pr: () => tx.invPurchaseRequest.findFirst({ orderBy: { purchaseRequestId: 'desc' }, select: { requestNo: true } }),
      po: () => tx.invPurchaseOrder.findFirst({ orderBy: { purchaseOrderId: 'desc' }, select: { poNo: true } }),
      grn: () => tx.invGrn.findFirst({ orderBy: { grnId: 'desc' }, select: { grnNo: true } }),
      iss: () => tx.invIssuance.findFirst({ orderBy: { issuanceId: 'desc' }, select: { issuanceNo: true } }),
      ret: () => tx.invReturn.findFirst({ orderBy: { returnId: 'desc' }, select: { returnNo: true } }),
      trf: () => tx.invTransfer.findFirst({ orderBy: { transferId: 'desc' }, select: { transferNo: true } }),
    } as const;
    const codeKeyMap = {
      pr: 'requestNo',
      po: 'poNo',
      grn: 'grnNo',
      iss: 'issuanceNo',
      ret: 'returnNo',
      trf: 'transferNo',
    } as const;
    const latest = await latestMap[model]();
    const latestCode = (latest?.[codeKeyMap[model] as keyof typeof latest] as string | undefined) ?? '';
    let nextNum = this.parseSequentialCodeSuffix(latestCode, prefix);
    if (nextNum <= 0) {
      const countMap = {
        pr: () => tx.invPurchaseRequest.count(),
        po: () => tx.invPurchaseOrder.count(),
        grn: () => tx.invGrn.count(),
        iss: () => tx.invIssuance.count(),
        ret: () => tx.invReturn.count(),
        trf: () => tx.invTransfer.count(),
      } as const;
      nextNum = await countMap[model]();
    }
    return `${prefix}-${String(nextNum + 1).padStart(6, '0')}`;
  }

  private async nextCode(prefix: string, model: 'pr' | 'po' | 'grn' | 'iss' | 'ret' | 'trf') {
    return this.nextCodeInTx(this.prisma, prefix, model);
  }

  private async getStockBalanceInTx(tx: Prisma.TransactionClient, itemId: number, storeId: number) {
    const sum = await tx.invStockLedger.aggregate({
      where: { itemId, storeId },
      _sum: { qtyIn: true, qtyOut: true },
    });
    return (sum._sum.qtyIn ?? 0) - (sum._sum.qtyOut ?? 0);
  }

  private async getStockBalance(itemId: number, storeId: number) {
    return this.getStockBalanceInTx(this.prisma, itemId, storeId);
  }

  async ensureStockInTx(tx: Prisma.TransactionClient, itemId: number, storeId: number, qty: number) {
    const balance = await this.getStockBalanceInTx(tx, itemId, storeId);
    if (balance < qty) {
      throw new BadRequestException(
        `Insufficient stock for item ${itemId} in store ${storeId}. Balance=${balance}, requested=${qty}`,
      );
    }
  }

  private async ensureStock(itemId: number, storeId: number, qty: number) {
    await this.ensureStockInTx(this.prisma, itemId, storeId, qty);
  }

  private toDate(value?: string) {
    return value ? new Date(value) : undefined;
  }

  private async writeLedgerRows(
    tx: Prisma.TransactionClient,
    args: Array<{
      movementType: InvMovementType;
      itemId: number;
      storeId: number;
      qtyIn?: number;
      qtyOut?: number;
      referenceType: string;
      referenceId: number;
      remarks?: string | null;
    }>,
  ) {
    if (!args.length) return;
    await tx.invStockLedger.createMany({
      data: args.map((a) => ({
        movementType: a.movementType,
        itemId: a.itemId,
        storeId: a.storeId,
        qtyIn: a.qtyIn ?? 0,
        qtyOut: a.qtyOut ?? 0,
        referenceType: a.referenceType,
        referenceId: a.referenceId,
        remarks: a.remarks ?? null,
      })),
    });
  }

  // setup - stores
  createStore(dto: CreateStoreDto) {
    return this.prisma.invStore.create({
      data: {
        storeName: dto.storeName,
        location: dto.location ?? dto.city,
        officeId: dto.officeId,
        isActive: dto.isActive ?? true,
      },
    });
  }
  listStores() {
    return this.prisma.invStore.findMany({
      orderBy: { storeId: 'asc' },
      include: { office: { select: { officeId: true, officeName: true } } },
    });
  }
  async getStore(storeId: number) {
    const row = await this.prisma.invStore.findUnique({ where: { storeId } });
    if (!row) throw new NotFoundException(`Store ${storeId} not found`);
    return row;
  }
  async updateStore(storeId: number, dto: UpdateStoreDto) {
    await this.getStore(storeId);
    return this.prisma.invStore.update({
      where: { storeId },
      data: {
        storeName: dto.storeName,
        location: dto.location ?? dto.city,
        officeId: dto.officeId,
        isActive: dto.isActive ?? true,
      },
    });
  }
  async deleteStore(storeId: number) {
    await this.getStore(storeId);
    return this.prisma.invStore.delete({ where: { storeId } });
  }

  // setup - categories
  createCategory(dto: CreateCategoryDto) {
    return this.prisma.invCategory.create({
      data: { categoryName: dto.categoryName, isActive: dto.isActive ?? true },
    });
  }
  listCategories() {
    return this.prisma.invCategory.findMany({ orderBy: { categoryId: 'asc' } });
  }
  async getCategory(categoryId: number) {
    const row = await this.prisma.invCategory.findUnique({ where: { categoryId } });
    if (!row) throw new NotFoundException(`Category ${categoryId} not found`);
    return row;
  }
  async updateCategory(categoryId: number, dto: UpdateCategoryDto) {
    await this.getCategory(categoryId);
    return this.prisma.invCategory.update({ where: { categoryId }, data: dto });
  }
  async deleteCategory(categoryId: number) {
    await this.getCategory(categoryId);
    return this.prisma.invCategory.delete({ where: { categoryId } });
  }

  // setup - subcategories
  createSubCategory(dto: CreateSubCategoryDto) {
    return this.prisma.invSubCategory.create({
      data: {
        categoryId: dto.categoryId,
        subCategoryName: dto.subCategoryName,
        isActive: dto.isActive ?? true,
      },
    });
  }
  listSubCategories() {
    return this.prisma.invSubCategory.findMany({
      include: { category: true },
      orderBy: [{ categoryId: 'asc' }, { subCategoryName: 'asc' }],
    });
  }
  async getSubCategory(subCategoryId: number) {
    const row = await this.prisma.invSubCategory.findUnique({
      where: { subCategoryId },
      include: { category: true },
    });
    if (!row) throw new NotFoundException(`SubCategory ${subCategoryId} not found`);
    return row;
  }
  async updateSubCategory(subCategoryId: number, dto: UpdateSubCategoryDto) {
    await this.getSubCategory(subCategoryId);
    return this.prisma.invSubCategory.update({
      where: { subCategoryId },
      data: {
        categoryId: dto.categoryId,
        subCategoryName: dto.subCategoryName,
        isActive: dto.isActive ?? true,
      },
    });
  }
  async deleteSubCategory(subCategoryId: number) {
    await this.getSubCategory(subCategoryId);
    return this.prisma.invSubCategory.delete({ where: { subCategoryId } });
  }

  // setup - groups
  createGroup(dto: CreateGroupDto) {
    return this.prisma.invGroup.create({
      data: {
        groupName: dto.groupName,
        description: dto.description,
        isActive: dto.isActive ?? true,
      },
    });
  }
  listGroups() {
    return this.prisma.invGroup.findMany({ orderBy: { groupId: 'asc' } });
  }
  async getGroup(groupId: number) {
    const row = await this.prisma.invGroup.findUnique({ where: { groupId } });
    if (!row) throw new NotFoundException(`Group ${groupId} not found`);
    return row;
  }
  async updateGroup(groupId: number, dto: UpdateGroupDto) {
    await this.getGroup(groupId);
    return this.prisma.invGroup.update({ where: { groupId }, data: dto });
  }
  async deleteGroup(groupId: number) {
    await this.getGroup(groupId);
    return this.prisma.invGroup.delete({ where: { groupId } });
  }

  // setup - vendors
  createVendor(dto: CreateInventoryVendorDto) {
    return this.prisma.invVendor.create({
      data: {
        vendorName: dto.vendorName,
        cityId: dto.cityId,
        contactPerson: dto.contactPerson,
        phone: dto.phone,
        email: dto.email,
        address: dto.address,
        isActive: dto.isActive ?? true,
      },
      include: { city: { select: { cityId: true, cityName: true } } },
    });
  }
  listVendors() {
    return this.prisma.invVendor.findMany({
      orderBy: { vendorId: 'asc' },
      include: { city: { select: { cityId: true, cityName: true } } },
    });
  }
  async getVendor(vendorId: number) {
    const row = await this.prisma.invVendor.findUnique({ where: { vendorId } });
    if (!row) throw new NotFoundException(`Vendor ${vendorId} not found`);
    return row;
  }
  async updateVendor(vendorId: number, dto: UpdateInventoryVendorDto) {
    await this.getVendor(vendorId);
    return this.prisma.invVendor.update({ where: { vendorId }, data: dto });
  }
  async deleteVendor(vendorId: number) {
    await this.getVendor(vendorId);
    return this.prisma.invVendor.delete({ where: { vendorId } });
  }

  // items
  private resolveItemAmounts(dto: CreateItemDto) {
    const amount = dto.amount;
    const taxAmount = dto.taxAmount;
    let totalAmount = dto.totalAmount;
    if (totalAmount === undefined && (amount !== undefined || taxAmount !== undefined)) {
      totalAmount = (amount ?? 0) + (taxAmount ?? 0);
    }
    return { amount, taxAmount, totalAmount };
  }

  createItem(dto: CreateItemDto) {
    const amounts = this.resolveItemAmounts(dto);
    return this.prisma.invItem.create({
      data: {
        sku: dto.sku,
        itemName: dto.itemName,
        categoryId: dto.categoryId,
        subCategoryId: dto.subCategoryId,
        groupId: dto.groupId,
        uom: dto.uom,
        ssnSidn: dto.ssnSidn,
        description: dto.description,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        amount: amounts.amount,
        taxAmount: amounts.taxAmount,
        totalAmount: amounts.totalAmount,
        reorderLevel: dto.reorderLevel ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
  }
  listItems() {
    return this.prisma.invItem.findMany({
      orderBy: { itemId: 'asc' },
      include: { category: true, subCategory: true, group: true },
    }).then(async (rows) => {
      const statusMap = await this.buildItemWorkflowStatusMap(rows.map((r) => r.itemId));
      return rows.map((row) => this.withItemStatus(row, statusMap));
    });
  }
  async getItem(itemId: number) {
    const row = await this.prisma.invItem.findUnique({
      where: { itemId },
      include: { category: true, subCategory: true, group: true },
    });
    if (!row) throw new NotFoundException(`Item ${itemId} not found`);
    const statusMap = await this.buildItemWorkflowStatusMap([row.itemId]);
    return this.withItemStatus(row, statusMap);
  }
  async getItemBySku(sku: string) {
    const row = await this.prisma.invItem.findUnique({
      where: { sku },
      include: { category: true, subCategory: true, group: true },
    });
    if (!row) throw new NotFoundException(`Item with SKU ${sku} not found`);
    const statusMap = await this.buildItemWorkflowStatusMap([row.itemId]);
    return this.withItemStatus(row, statusMap);
  }
  searchItems(q?: string) {
    return this.prisma.invItem.findMany({
      where: q
        ? {
            OR: [
              { itemName: { contains: q, mode: 'insensitive' } },
              { sku: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { itemId: 'asc' },
      include: { category: true, subCategory: true, group: true },
    }).then(async (rows) => {
      const statusMap = await this.buildItemWorkflowStatusMap(rows.map((r) => r.itemId));
      return rows.map((row) => this.withItemStatus(row, statusMap));
    });
  }

  async listItemsWorkflowSummary(query?: ItemWorkflowSummaryQueryDto) {
    const createdAtFilter =
      query?.from || query?.to
        ? {
            gte: query?.from ? new Date(query.from) : undefined,
            lte: query?.to ? new Date(query.to) : undefined,
          }
        : undefined;

    const items = await this.prisma.invItem.findMany({
      where: query?.itemId ? { itemId: query.itemId } : undefined,
      orderBy: { itemId: 'asc' },
      include: { category: true, subCategory: true, group: true },
    });
    const itemIds = items.map((x) => x.itemId);
    const statusMap = await this.buildItemWorkflowStatusMap(itemIds, createdAtFilter);

    const [prLines, poLines, grnLines, issuanceLines] = await Promise.all([
      this.prisma.invPurchaseRequestLine.findMany({
        where: { itemId: { in: itemIds }, createdAt: createdAtFilter },
        include: {
          purchaseRequest: {
            select: {
              purchaseRequestId: true,
              requestNo: true,
              status: true,
              officeId: true,
              storeId: true,
              createdAt: true,
            },
          },
        },
        orderBy: { purchaseRequestLineId: 'desc' },
      }),
      this.prisma.invPurchaseOrderLine.findMany({
        where: { itemId: { in: itemIds }, createdAt: createdAtFilter },
        include: {
          purchaseOrder: {
            select: {
              purchaseOrderId: true,
              poNo: true,
              status: true,
              vendorId: true,
              storeId: true,
              createdAt: true,
            },
          },
        },
        orderBy: { purchaseOrderLineId: 'desc' },
      }),
      this.prisma.invGrnLine.findMany({
        where: { itemId: { in: itemIds }, createdAt: createdAtFilter },
        include: {
          grn: {
            select: {
              grnId: true,
              grnNo: true,
              status: true,
              storeId: true,
              purchaseOrderId: true,
              createdAt: true,
            },
          },
        },
        orderBy: { grnLineId: 'desc' },
      }),
      this.prisma.invIssuanceLine.findMany({
        where: { itemId: { in: itemIds }, createdAt: createdAtFilter },
        include: {
          issuance: {
            select: {
              issuanceId: true,
              issuanceNo: true,
              storeId: true,
              createdAt: true,
            },
          },
        },
        orderBy: { issuanceLineId: 'desc' },
      }),
    ]);

    const prByItem = new Map<number, Array<Record<string, unknown>>>();
    for (const line of prLines) {
      const list = prByItem.get(line.itemId) ?? [];
      list.push({
        purchaseRequestLineId: line.purchaseRequestLineId,
        purchaseRequestId: line.purchaseRequestId,
        qty: line.qty,
        note: line.note,
        createdAt: line.createdAt,
        purchaseRequest: line.purchaseRequest,
      });
      prByItem.set(line.itemId, list);
    }

    const poByItem = new Map<number, Array<Record<string, unknown>>>();
    for (const line of poLines) {
      const list = poByItem.get(line.itemId) ?? [];
      list.push({
        purchaseOrderLineId: line.purchaseOrderLineId,
        purchaseOrderId: line.purchaseOrderId,
        qty: line.qty,
        unitPrice: line.unitPrice,
        note: line.note,
        createdAt: line.createdAt,
        purchaseOrder: line.purchaseOrder,
      });
      poByItem.set(line.itemId, list);
    }

    const grnByItem = new Map<number, Array<Record<string, unknown>>>();
    for (const line of grnLines) {
      const list = grnByItem.get(line.itemId) ?? [];
      list.push({
        grnLineId: line.grnLineId,
        grnId: line.grnId,
        qtyReceived: line.qtyReceived,
        note: line.note,
        createdAt: line.createdAt,
        grn: line.grn,
      });
      grnByItem.set(line.itemId, list);
    }

    const issuanceByItem = new Map<number, Array<Record<string, unknown>>>();
    for (const line of issuanceLines) {
      const list = issuanceByItem.get(line.itemId) ?? [];
      list.push({
        issuanceLineId: line.issuanceLineId,
        issuanceId: line.issuanceId,
        qty: line.qty,
        note: line.note,
        createdAt: line.createdAt,
        issuance: line.issuance,
      });
      issuanceByItem.set(line.itemId, list);
    }

    const result = items.map((item) => ({
      ...item,
      status: statusMap.get(item.itemId) ?? 'NONE',
      entries: {
        purchaseRequests: prByItem.get(item.itemId) ?? [],
        purchaseOrders: poByItem.get(item.itemId) ?? [],
        grns: grnByItem.get(item.itemId) ?? [],
        issuances: issuanceByItem.get(item.itemId) ?? [],
      },
    }));
    return query?.status ? result.filter((x) => x.status === query.status) : result;
  }
  async updateItem(itemId: number, dto: UpdateItemDto) {
    await this.getItem(itemId);
    const amounts = this.resolveItemAmounts(dto);
    return this.prisma.invItem.update({
      where: { itemId },
      data: {
        sku: dto.sku,
        itemName: dto.itemName,
        categoryId: dto.categoryId,
        subCategoryId: dto.subCategoryId,
        groupId: dto.groupId,
        uom: dto.uom,
        ssnSidn: dto.ssnSidn,
        description: dto.description,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : undefined,
        amount: amounts.amount,
        taxAmount: amounts.taxAmount,
        totalAmount: amounts.totalAmount,
        reorderLevel: dto.reorderLevel,
        isActive: dto.isActive,
      },
    });
  }
  async deleteItem(itemId: number) {
    await this.getItem(itemId);
    return this.prisma.invItem.delete({ where: { itemId } });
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

      const poNo = await this.nextCode('PO', 'po');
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
      const grnNo = await this.nextCodeInTx(tx, 'GRN', 'grn');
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

  async createIssuanceInTx(
    tx: Prisma.TransactionClient,
    dto: CreateIssuanceDto & { saleId?: number; sourceReference?: string; userId: number },
  ) {
    const issuanceNo = await this.nextCodeInTx(tx, 'ISS', 'iss');
    const created = await tx.invIssuance.create({
      data: {
        issuanceNo,
        storeId: dto.storeId,
        saleId: dto.saleId,
        sourceReference: dto.sourceReference,
        issuedTo: dto.issuedTo,
        remarks: dto.remarks,
        issuedByUserId: dto.userId,
        lines: { create: dto.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, note: l.note })) },
      },
      include: { lines: true },
    });
    await this.writeLedgerRows(
      tx,
      created.lines.map((l) => ({
        movementType: InvMovementType.ISSUANCE_OUT,
        itemId: l.itemId,
        storeId: dto.storeId,
        qtyOut: l.qty,
        referenceType: dto.saleId != null ? 'SALE' : 'ISSUANCE',
        referenceId: dto.saleId ?? created.issuanceId,
        remarks: dto.sourceReference ?? dto.remarks,
      })),
    );
    return created;
  }

  // movements
  async createIssuance(dto: CreateIssuanceDto, userId: number) {
    for (const line of dto.lines) {
      await this.ensureStock(line.itemId, dto.storeId, line.qty);
    }
    return this.prisma.$transaction(async (tx) => {
      return this.createIssuanceInTx(tx, { ...dto, userId });
    });
  }
  listIssuance() {
    return this.prisma.invIssuance.findMany({
      include: {
        lines: { include: { item: true } },
        store: true,
        sale: { select: { saleId: true, saleCode: true, isActive: true } },
      },
      orderBy: { issuanceId: 'desc' },
    });
  }
  async getIssuance(issuanceId: number) {
    const row = await this.prisma.invIssuance.findUnique({
      where: { issuanceId },
      include: {
        lines: { include: { item: true } },
        store: true,
        sale: { select: { saleId: true, saleCode: true, isActive: true } },
      },
    });
    if (!row) throw new NotFoundException(`Issuance ${issuanceId} not found`);
    return row;
  }
  async updateIssuance(issuanceId: number, dto: UpdateIssuanceDto) {
    await this.getIssuance(issuanceId);
    return this.prisma.invIssuance.update({
      where: { issuanceId },
      data: { storeId: dto.storeId, issuedTo: dto.issuedTo, remarks: dto.remarks },
    });
  }

  async reverseIssuanceInTx(
    tx: Prisma.TransactionClient,
    issuanceId: number,
    opts: {
      referenceType: string;
      referenceId: number;
      remarks?: string;
      allowSaleLinked?: boolean;
    },
  ) {
    const issuance = await tx.invIssuance.findUnique({
      where: { issuanceId },
      include: { lines: true, operationsAssignment: { select: { saleId: true } } },
    });
    if (!issuance) throw new NotFoundException(`Issuance ${issuanceId} not found`);
    if (issuance.saleId && !opts.allowSaleLinked) {
      throw new BadRequestException(
        'Sale-linked issuance cannot be removed directly. Void the sale or reopen the operations stage instead.',
      );
    }

    if (issuance.lines.length > 0) {
      await this.writeLedgerRows(
        tx,
        issuance.lines.map((line) => ({
          movementType: InvMovementType.RETURN_IN,
          itemId: line.itemId,
          storeId: issuance.storeId,
          qtyIn: line.qty,
          referenceType: opts.referenceType,
          referenceId: opts.referenceId,
          remarks: opts.remarks ?? `Stock reversal for issuance ${issuance.issuanceNo}`,
        })),
      );
    }

    if (issuance.operationsAssignment?.saleId) {
      await tx.saleOperationsAssignment.update({
        where: { saleId: issuance.operationsAssignment.saleId },
        data: { issuanceId: null },
      });
    }

    await tx.invIssuance.delete({ where: { issuanceId } });
    return issuance;
  }

  async deleteIssuance(issuanceId: number) {
    return this.prisma.$transaction(async (tx) => {
      await this.reverseIssuanceInTx(tx, issuanceId, {
        referenceType: 'ISSUANCE_DELETE',
        referenceId: issuanceId,
        remarks: `Deleted issuance #${issuanceId}`,
      });
      return { deleted: true, issuanceId };
    });
  }

  async createReturn(dto: CreateReturnDto, userId: number) {
    return this.prisma.$transaction(async (tx) => {
      const returnNo = await this.nextCodeInTx(tx, 'RET', 'ret');
      const created = await tx.invReturn.create({
        data: {
          returnNo,
          storeId: dto.storeId,
          sourceReference: dto.sourceReference,
          remarks: dto.remarks,
          returnedByUserId: userId,
          lines: { create: dto.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, note: l.note })) },
        },
        include: { lines: true },
      });
      await this.writeLedgerRows(
        tx,
        created.lines.map((l) => ({
          movementType: InvMovementType.RETURN_IN,
          itemId: l.itemId,
          storeId: dto.storeId,
          qtyIn: l.qty,
          referenceType: 'RETURN',
          referenceId: created.returnId,
          remarks: dto.remarks,
        })),
      );
      return created;
    });
  }
  listReturns() {
    return this.prisma.invReturn.findMany({ include: { lines: true, store: true }, orderBy: { returnId: 'desc' } });
  }
  async getReturn(returnId: number) {
    const row = await this.prisma.invReturn.findUnique({ where: { returnId }, include: { lines: true, store: true } });
    if (!row) throw new NotFoundException(`Return ${returnId} not found`);
    return row;
  }
  async updateReturn(returnId: number, dto: UpdateReturnDto) {
    await this.getReturn(returnId);
    return this.prisma.invReturn.update({
      where: { returnId },
      data: { storeId: dto.storeId, sourceReference: dto.sourceReference, remarks: dto.remarks },
    });
  }
  async deleteReturn(returnId: number) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.invReturn.findUnique({
        where: { returnId },
        include: { lines: true },
      });
      if (!row) throw new NotFoundException(`Return ${returnId} not found`);

      if (row.lines.length > 0) {
        await this.writeLedgerRows(
          tx,
          row.lines.map((line) => ({
            movementType: InvMovementType.ISSUANCE_OUT,
            itemId: line.itemId,
            storeId: row.storeId,
            qtyOut: line.qty,
            referenceType: 'RETURN_DELETE',
            referenceId: returnId,
            remarks: `Reversal of deleted return ${row.returnNo}`,
          })),
        );
      }

      await tx.invReturn.delete({ where: { returnId } });
      return { deleted: true, returnId };
    });
  }

  async createTransfer(dto: CreateTransferDto, userId: number) {
    if (dto.fromStoreId === dto.toStoreId) {
      throw new BadRequestException('Transfer source and destination must be different stores');
    }
    for (const line of dto.lines) {
      await this.ensureStock(line.itemId, dto.fromStoreId, line.qty);
    }
    return this.prisma.$transaction(async (tx) => {
      const transferNo = await this.nextCodeInTx(tx, 'TRF', 'trf');
      const created = await tx.invTransfer.create({
        data: {
          transferNo,
          fromStoreId: dto.fromStoreId,
          toStoreId: dto.toStoreId,
          remarks: dto.remarks,
          transferredByUserId: userId,
          lines: { create: dto.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, note: l.note })) },
        },
        include: { lines: true },
      });
      const rows = created.lines.flatMap((l) => [
        {
          movementType: InvMovementType.TRANSFER_OUT,
          itemId: l.itemId,
          storeId: dto.fromStoreId,
          qtyOut: l.qty,
          referenceType: 'TRANSFER',
          referenceId: created.transferId,
          remarks: dto.remarks,
        },
        {
          movementType: InvMovementType.TRANSFER_IN,
          itemId: l.itemId,
          storeId: dto.toStoreId,
          qtyIn: l.qty,
          referenceType: 'TRANSFER',
          referenceId: created.transferId,
          remarks: dto.remarks,
        },
      ]);
      await this.writeLedgerRows(tx, rows);
      return created;
    });
  }
  listTransfers() {
    return this.prisma.invTransfer.findMany({
      include: { lines: true, fromStore: true, toStore: true },
      orderBy: { transferId: 'desc' },
    });
  }
  async getTransfer(transferId: number) {
    const row = await this.prisma.invTransfer.findUnique({
      where: { transferId },
      include: { lines: true, fromStore: true, toStore: true },
    });
    if (!row) throw new NotFoundException(`Transfer ${transferId} not found`);
    return row;
  }
  async updateTransfer(transferId: number, dto: UpdateTransferDto) {
    await this.getTransfer(transferId);
    return this.prisma.invTransfer.update({
      where: { transferId },
      data: {
        fromStoreId: dto.fromStoreId,
        toStoreId: dto.toStoreId,
        remarks: dto.remarks,
      },
    });
  }
  async deleteTransfer(transferId: number) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.invTransfer.findUnique({
        where: { transferId },
        include: { lines: true },
      });
      if (!row) throw new NotFoundException(`Transfer ${transferId} not found`);

      if (row.lines.length > 0) {
        const rows = row.lines.flatMap((line) => [
          {
            movementType: InvMovementType.TRANSFER_IN,
            itemId: line.itemId,
            storeId: row.fromStoreId,
            qtyIn: line.qty,
            referenceType: 'TRANSFER_DELETE',
            referenceId: transferId,
            remarks: `Reversal of deleted transfer ${row.transferNo}`,
          },
          {
            movementType: InvMovementType.TRANSFER_OUT,
            itemId: line.itemId,
            storeId: row.toStoreId,
            qtyOut: line.qty,
            referenceType: 'TRANSFER_DELETE',
            referenceId: transferId,
            remarks: `Reversal of deleted transfer ${row.transferNo}`,
          },
        ]);
        await this.writeLedgerRows(tx, rows);
      }

      await tx.invTransfer.delete({ where: { transferId } });
      return { deleted: true, transferId };
    });
  }

  // reports and utility
  async inventoryCard(query: InventoryCardQueryDto) {
    const where: Prisma.InvStockLedgerWhereInput = {
      itemId: query.item_id,
      storeId: query.store_id,
      movementDate: {
        gte: this.toDate(query.date_from),
        lte: this.toDate(query.date_to),
      },
    };
    const [rows, sum] = await Promise.all([
      this.prisma.invStockLedger.findMany({
        where,
        include: { item: { include: { category: true, subCategory: true, group: true } }, store: true },
        orderBy: { movementDate: 'desc' },
      }),
      this.prisma.invStockLedger.aggregate({
        where,
        _sum: { qtyIn: true, qtyOut: true },
      }),
    ]);
    return {
      balance: (sum._sum.qtyIn ?? 0) - (sum._sum.qtyOut ?? 0),
      totalIn: sum._sum.qtyIn ?? 0,
      totalOut: sum._sum.qtyOut ?? 0,
      rows,
    };
  }

  private dateWhere(query: ReportQueryDto): Prisma.DateTimeFilter {
    return {
      gte: this.toDate(query.date_from),
      lte: this.toDate(query.date_to),
    };
  }

  reportStock(query: ReportQueryDto) {
    const movementDate = this.dateWhere(query);
    return this.prisma.invStockLedger
      .groupBy({
        by: ['itemId', 'storeId'],
        where: {
          storeId: query.store_id,
          movementDate,
        },
        _sum: { qtyIn: true, qtyOut: true },
      })
      .then(async (groups) => {
        const itemIds = Array.from(new Set(groups.map((g) => g.itemId)));
        const storeIds = Array.from(new Set(groups.map((g) => g.storeId)));
        const [items, stores] = await Promise.all([
          this.prisma.invItem.findMany({
            where: { itemId: { in: itemIds } },
            include: { category: true, subCategory: true, group: true },
          }),
          this.prisma.invStore.findMany({
            where: { storeId: { in: storeIds } },
            select: { storeId: true, storeName: true, location: true },
          }),
        ]);
        const itemById = new Map(items.map((i) => [i.itemId, i]));
        const storeById = new Map(stores.map((s) => [s.storeId, s]));
        return groups
          .map((g) => {
            const item = itemById.get(g.itemId) ?? null;
            const store = storeById.get(g.storeId) ?? null;
            const balance = (g._sum.qtyIn ?? 0) - (g._sum.qtyOut ?? 0);
            return {
              itemId: g.itemId,
              storeId: g.storeId,
              balance,
              totalIn: g._sum.qtyIn ?? 0,
              totalOut: g._sum.qtyOut ?? 0,
              item,
              store,
            };
          })
          .sort((a, b) => (a.item?.itemName ?? '').localeCompare(b.item?.itemName ?? ''));
      });
  }
  reportIssuance(query: ReportQueryDto) {
    return this.prisma.invIssuance.findMany({
      where: { storeId: query.store_id, createdAt: this.dateWhere(query) },
      include: {
        lines: { include: { item: { include: { category: true, group: true } } } },
        store: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  reportReturns(query: ReportQueryDto) {
    return this.prisma.invReturn.findMany({
      where: { storeId: query.store_id, createdAt: this.dateWhere(query) },
      include: {
        lines: { include: { item: { include: { category: true, group: true } } } },
        store: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  reportTransfers(query: ReportQueryDto) {
    return this.prisma.invTransfer.findMany({
      where: {
        OR: query.store_id
          ? [{ fromStoreId: query.store_id }, { toStoreId: query.store_id }]
          : undefined,
        createdAt: this.dateWhere(query),
      },
      include: {
        lines: { include: { item: { include: { category: true, group: true } } } },
        fromStore: true,
        toStore: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  reportPurchase(query: ReportQueryDto) {
    return this.prisma.invPurchaseOrder.findMany({
      where: {
        storeId: query.store_id,
        createdAt: this.dateWhere(query),
        ...(query.item_id
          ? { lines: { some: { itemId: query.item_id } } }
          : {}),
      },
      include: {
        lines: {
          include: {
            item: { include: { category: true, subCategory: true, group: true } },
          },
        },
        store: true,
        vendor: true,
        shipToOffice: true,
        shipToStore: true,
        purchaseRequest: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  reportPurchaseRequests(query: ReportQueryDto) {
    return this.prisma.invPurchaseRequest.findMany({
      where: {
        storeId: query.store_id,
        createdAt: this.dateWhere(query),
        ...(query.item_id
          ? { lines: { some: { itemId: query.item_id } } }
          : {}),
      },
      include: {
        lines: {
          include: {
            item: { include: { category: true, subCategory: true, group: true } },
          },
        },
        store: true,
        office: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  reportGrn(query: ReportQueryDto) {
    return this.prisma.invGrn.findMany({
      where: { storeId: query.store_id, createdAt: this.dateWhere(query) },
      include: {
        lines: { include: { item: true } },
        store: true,
        office: true,
        purchaseOrder: { include: { shipToOffice: true, shipToStore: true, purchaseRequest: true } },
      },
      orderBy: { createdAt: 'desc' },
    }).then(async (rows) => Promise.all(rows.map((r) => this.enrichGrnUsers(this.normalizeGrnStoreFromPo(r)))));
  }

  overviewItems() {
    return this.listItems();
  }
  overviewPurchaseRequests() {
    return this.listPurchaseRequests();
  }

  async listAvailableDeviceUnits(storeId: number, deviceId?: number) {
    let nameKeyword: string | undefined;
    if (deviceId) {
      const device = await this.prisma.device.findUnique({
        where: { deviceId },
        select: { deviceName: true },
      });
      nameKeyword = device?.deviceName?.split('(')[0]?.trim() || device?.deviceName;
    }

    const items = await this.prisma.invItem.findMany({
      where: {
        isActive: true,
        sku: { startsWith: 'IMEI-' },
        ...(nameKeyword
          ? { itemName: { contains: nameKeyword, mode: 'insensitive' as const } }
          : {}),
      },
      select: { itemId: true, sku: true, itemName: true },
      orderBy: { sku: 'asc' },
    });

    const units: Array<{
      itemId: number;
      sku: string;
      imei: string;
      itemName: string;
      balance: number;
    }> = [];

    for (const item of items) {
      const imei = item.sku.startsWith('IMEI-') ? item.sku.slice(5) : item.sku;
      if (!/^\d{15}$/.test(imei)) continue;

      const balance = await this.getStockBalance(item.itemId, storeId);
      if (balance <= 0) continue;

      units.push({
        itemId: item.itemId,
        sku: item.sku,
        imei,
        itemName: item.itemName,
        balance,
      });
    }

    return units;
  }

  async dropdownVendors(cityId?: number) {
    const rows = await this.prisma.invVendor.findMany({
      where: { isActive: true },
      select: { vendorId: true, vendorName: true, cityId: true, address: true },
      orderBy: { vendorName: 'asc' },
    });
    if (!cityId) return { vendors: rows };

    const city = await this.prisma.city.findUnique({
      where: { cityId },
      select: { cityName: true },
    });
    if (!city) return { vendors: rows };

    const cityName = city.cityName.toLowerCase();
    const vendors = rows.filter((vendor) => {
      if (vendor.cityId === cityId) return true;
      return (vendor.address || '').toLowerCase().includes(cityName);
    });
    return { vendors };
  }

  async dropdowns(resources?: string) {
    const set = new Set((resources ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean));
    const includeAll = set.size === 0;
    const result: Record<string, unknown> = {};
    if (includeAll || set.has('stores')) {
      result.stores = await this.prisma.invStore.findMany({
        select: { storeId: true, storeName: true, officeId: true, location: true },
        orderBy: { storeName: 'asc' },
      });
    }
    if (includeAll || set.has('items')) {
      result.items = await this.prisma.invItem.findMany({
        select: { itemId: true, itemName: true, sku: true, uom: true, ssnSidn: true, categoryId: true, subCategoryId: true },
        orderBy: { itemName: 'asc' },
      });
    }
    if (includeAll || set.has('vendors')) {
      const { vendors } = await this.dropdownVendors();
      result.vendors = vendors;
    }
    if (includeAll || set.has('categories')) {
      result.categories = await this.prisma.invCategory.findMany({ select: { categoryId: true, categoryName: true }, orderBy: { categoryName: 'asc' } });
    }
    if (includeAll || set.has('subcategories')) {
      result.subcategories = await this.prisma.invSubCategory.findMany({
        select: { subCategoryId: true, subCategoryName: true, categoryId: true },
        orderBy: [{ categoryId: 'asc' }, { subCategoryName: 'asc' }],
      });
    }
    return result;
  }

  async dashboardStats() {
    const [items, stores, prs, pos, grn, issuance, returns, transfers] = await Promise.all([
      this.prisma.invItem.count(),
      this.prisma.invStore.count(),
      this.prisma.invPurchaseRequest.count(),
      this.prisma.invPurchaseOrder.count(),
      this.prisma.invGrn.count(),
      this.prisma.invIssuance.count(),
      this.prisma.invReturn.count(),
      this.prisma.invTransfer.count(),
    ]);
    return { items, stores, purchaseRequests: prs, purchaseOrders: pos, grn, issuance, returns, transfers };
  }

  async lowStockItems() {
    const items = await this.prisma.invItem.findMany({
      where: { isActive: true },
      select: { itemId: true, itemName: true, sku: true, reorderLevel: true },
    });
    const rows = await Promise.all(
      items.map(async (item) => {
        const sum = await this.prisma.invStockLedger.aggregate({
          where: { itemId: item.itemId },
          _sum: { qtyIn: true, qtyOut: true },
        });
        const balance = (sum._sum.qtyIn ?? 0) - (sum._sum.qtyOut ?? 0);
        return { ...item, balance };
      }),
    );
    return rows.filter((x) => x.balance <= x.reorderLevel);
  }

  async outOfStockItems() {
    const low = await this.lowStockItems();
    return low.filter((x) => x.balance <= 0);
  }
}
