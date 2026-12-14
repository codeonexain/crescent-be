import {
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { InventoryCoreService } from './inventory-core.service';

@Injectable()
export class InventoryStockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly core: InventoryCoreService,
  ) {}

  getStockBalance(itemId: number, storeId: number) {
    return this.core.getStockBalance(itemId, storeId);
  }

  getStockBalanceInTx(tx: Prisma.TransactionClient, itemId: number, storeId: number) {
    return this.core.getStockBalanceInTx(tx, itemId, storeId);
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

      const balance = await this.core.getStockBalance(item.itemId, storeId);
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
