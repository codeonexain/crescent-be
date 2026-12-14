import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import {
  InvMovementType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class InventoryCoreService {
  constructor(private readonly prisma: PrismaService) {}

  parseSequentialCodeSuffix(code: string, prefix: string): number {
    if (!code) return 0;
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = code.match(new RegExp(`^${escaped}-(\\d+)$`));
    return match ? Number.parseInt(match[1], 10) : 0;
  }

  async nextCodeInTx(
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

  async nextCode(prefix: string, model: 'pr' | 'po' | 'grn' | 'iss' | 'ret' | 'trf') {
    return this.nextCodeInTx(this.prisma, prefix, model);
  }

  async getStockBalanceInTx(tx: Prisma.TransactionClient, itemId: number, storeId: number) {
    const sum = await tx.invStockLedger.aggregate({
      where: { itemId, storeId },
      _sum: { qtyIn: true, qtyOut: true },
    });
    return (sum._sum.qtyIn ?? 0) - (sum._sum.qtyOut ?? 0);
  }

  async getStockBalance(itemId: number, storeId: number) {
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

  async ensureStock(itemId: number, storeId: number, qty: number) {
    await this.ensureStockInTx(this.prisma, itemId, storeId, qty);
  }

  toDate(value?: string) {
    return value ? new Date(value) : undefined;
  }

  async writeLedgerRows(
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
}
