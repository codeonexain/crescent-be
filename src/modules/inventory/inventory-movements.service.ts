import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  InvMovementType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateIssuanceDto,
  CreateReturnDto,
  CreateTransferDto,
  UpdateIssuanceDto,
  UpdateReturnDto,
  UpdateTransferDto,
} from './dto/inventory.dto';
import { InventoryCoreService } from './inventory-core.service';

@Injectable()
export class InventoryMovementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly core: InventoryCoreService,
  ) {}

  /** Re-export for callers that inject movements service directly. */
  ensureStockInTx(tx: Prisma.TransactionClient, itemId: number, storeId: number, qty: number) {
    return this.core.ensureStockInTx(tx, itemId, storeId, qty);
  }

  async createIssuanceInTx(
    tx: Prisma.TransactionClient,
    dto: CreateIssuanceDto & { saleId?: number; sourceReference?: string; userId: number },
  ) {
    const issuanceNo = await this.core.nextCodeInTx(tx, 'ISS', 'iss');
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
    await this.core.writeLedgerRows(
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
      await this.core.ensureStock(line.itemId, dto.storeId, line.qty);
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
      await this.core.writeLedgerRows(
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
      const returnNo = await this.core.nextCodeInTx(tx, 'RET', 'ret');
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
      await this.core.writeLedgerRows(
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
        await this.core.writeLedgerRows(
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
      await this.core.ensureStock(line.itemId, dto.fromStoreId, line.qty);
    }
    return this.prisma.$transaction(async (tx) => {
      const transferNo = await this.core.nextCodeInTx(tx, 'TRF', 'trf');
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
      await this.core.writeLedgerRows(tx, rows);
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
        await this.core.writeLedgerRows(tx, rows);
      }

      await tx.invTransfer.delete({ where: { transferId } });
      return { deleted: true, transferId };
    });
  }
}
