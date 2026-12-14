import {
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  InventoryCardQueryDto,
  ReportQueryDto,
} from './dto/inventory.dto';
import { InventoryCoreService } from './inventory-core.service';
import { InventoryItemsService } from './inventory-items.service';
import { InventoryProcurementService } from './inventory-procurement.service';

@Injectable()
export class InventoryReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly core: InventoryCoreService,
    private readonly items: InventoryItemsService,
    private readonly procurement: InventoryProcurementService,
  ) {}

  async inventoryCard(query: InventoryCardQueryDto) {
    const where: Prisma.InvStockLedgerWhereInput = {
      itemId: query.item_id,
      storeId: query.store_id,
      movementDate: {
        gte: this.core.toDate(query.date_from),
        lte: this.core.toDate(query.date_to),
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
      gte: this.core.toDate(query.date_from),
      lte: this.core.toDate(query.date_to),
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
    }).then(async (rows) => Promise.all(rows.map((r) => this.procurement.enrichGrnUsers(this.procurement.normalizeGrnStoreFromPo(r)))));
  }

  async reportStockByOffice(query: ReportQueryDto) {
    const movementDate = this.dateWhere(query);
    const groups = await this.prisma.invStockLedger.groupBy({
      by: ['itemId', 'storeId'],
      where: {
        storeId: query.store_id,
        itemId: query.item_id,
        movementDate,
      },
      _sum: { qtyIn: true, qtyOut: true },
    });
    const itemIds = Array.from(new Set(groups.map((g) => g.itemId)));
    const storeIds = Array.from(new Set(groups.map((g) => g.storeId)));
    const [items, stores] = await Promise.all([
      this.prisma.invItem.findMany({
        where: { itemId: { in: itemIds } },
        include: { category: true, subCategory: true, group: true },
      }),
      this.prisma.invStore.findMany({
        where: { storeId: { in: storeIds } },
        select: {
          storeId: true,
          storeName: true,
          location: true,
          officeId: true,
          office: { select: { officeId: true, officeName: true } },
        },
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
          officeId: store?.officeId ?? store?.office?.officeId ?? null,
          balance,
          totalIn: g._sum.qtyIn ?? 0,
          totalOut: g._sum.qtyOut ?? 0,
          item,
          store,
          office: store?.office ?? null,
        };
      })
      .sort((a, b) => {
        const officeCmp = (a.office?.officeName ?? '').localeCompare(b.office?.officeName ?? '');
        if (officeCmp !== 0) return officeCmp;
        return (a.item?.itemName ?? '').localeCompare(b.item?.itemName ?? '');
      });
  }

  reportOpenPurchaseOrders(query: ReportQueryDto) {
    return this.prisma.invPurchaseOrder.findMany({
      where: {
        storeId: query.store_id,
        createdAt: this.dateWhere(query),
        status: 'APPROVED',
        deliveryStatus: { in: ['PENDING', 'IN_TRANSIT'] },
        ...(query.item_id ? { lines: { some: { itemId: query.item_id } } } : {}),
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

  async reportGrnVsIssued(query: ReportQueryDto) {
    const createdAt = this.dateWhere(query);
    const [grns, issuances] = await Promise.all([
      this.prisma.invGrn.findMany({
        where: { storeId: query.store_id, createdAt },
        include: {
          lines: { include: { item: { include: { category: true, group: true } } } },
          store: true,
          office: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.invIssuance.findMany({
        where: { storeId: query.store_id, createdAt },
        include: {
          lines: { include: { item: { include: { category: true, group: true } } } },
          store: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const qtyByItemStore = new Map<string, { itemId: number; storeId: number; grnQty: number; issuedQty: number }>();
    const bump = (itemId: number, storeId: number, field: 'grnQty' | 'issuedQty', qty: number) => {
      const key = `${itemId}:${storeId}`;
      const row = qtyByItemStore.get(key) ?? { itemId, storeId, grnQty: 0, issuedQty: 0 };
      row[field] += qty;
      qtyByItemStore.set(key, row);
    };

    for (const grn of grns) {
      for (const line of grn.lines) {
        bump(line.itemId, grn.storeId ?? 0, 'grnQty', Number(line.qtyReceived ?? 0));
      }
    }
    for (const issuance of issuances) {
      for (const line of issuance.lines) {
        bump(line.itemId, issuance.storeId ?? 0, 'issuedQty', Number(line.qty ?? 0));
      }
    }

    const pairs = Array.from(qtyByItemStore.values());
    const itemIds = Array.from(new Set(pairs.map((p) => p.itemId)));
    const storeIds = Array.from(new Set(pairs.map((p) => p.storeId).filter((id) => id > 0)));
    const [items, stores] = await Promise.all([
      this.prisma.invItem.findMany({
        where: { itemId: { in: itemIds } },
        include: { category: true, group: true },
      }),
      this.prisma.invStore.findMany({
        where: { storeId: { in: storeIds } },
        select: { storeId: true, storeName: true, location: true },
      }),
    ]);
    const itemById = new Map(items.map((i) => [i.itemId, i]));
    const storeById = new Map(stores.map((s) => [s.storeId, s]));

    return {
      from: query.date_from ?? null,
      to: query.date_to ?? null,
      summary: pairs
        .map((p) => ({
          ...p,
          variance: p.grnQty - p.issuedQty,
          item: itemById.get(p.itemId) ?? null,
          store: storeById.get(p.storeId) ?? null,
        }))
        .sort((a, b) => (a.item?.itemName ?? '').localeCompare(b.item?.itemName ?? '')),
      grns,
      issuances,
    };
  }

  async reportLowStockByStore(query: ReportQueryDto) {
    const stores = await this.prisma.invStore.findMany({
      where: {
        isActive: true,
        ...(query.store_id ? { storeId: query.store_id } : {}),
      },
      select: {
        storeId: true,
        storeName: true,
        location: true,
        office: { select: { officeId: true, officeName: true } },
      },
      orderBy: { storeName: 'asc' },
    });
    const items = await this.prisma.invItem.findMany({
      where: {
        isActive: true,
        ...(query.item_id ? { itemId: query.item_id } : {}),
      },
      include: { category: true, subCategory: true, group: true },
    });

    const rows: Array<{
      itemId: number;
      storeId: number;
      balance: number;
      reorderLevel: number;
      item: (typeof items)[number];
      store: (typeof stores)[number];
      office: (typeof stores)[number]['office'];
    }> = [];

    for (const store of stores) {
      for (const item of items) {
        const sum = await this.prisma.invStockLedger.aggregate({
          where: { itemId: item.itemId, storeId: store.storeId },
          _sum: { qtyIn: true, qtyOut: true },
        });
        const balance = (sum._sum.qtyIn ?? 0) - (sum._sum.qtyOut ?? 0);
        if (balance <= item.reorderLevel) {
          rows.push({
            itemId: item.itemId,
            storeId: store.storeId,
            balance,
            reorderLevel: item.reorderLevel,
            item,
            store,
            office: store.office,
          });
        }
      }
    }

    return rows.sort((a, b) => {
      const storeCmp = a.store.storeName.localeCompare(b.store.storeName);
      if (storeCmp !== 0) return storeCmp;
      return a.item.itemName.localeCompare(b.item.itemName);
    });
  }

  overviewItems() {
    return this.items.listItems();
  }
  overviewPurchaseRequests() {
    return this.procurement.listPurchaseRequests();
  }
}
