import { Module } from '@nestjs/common';
import { InventoryDashboardController } from './inventory-dashboard.controller';
import { InventoryItemsController } from './inventory-items.controller';
import { InventoryMovementsController } from './inventory-movements.controller';
import { InventoryProcurementController } from './inventory-procurement.controller';
import { InventoryReportsController } from './inventory-reports.controller';
import { InventorySetupController } from './inventory-setup.controller';
import { InventoryUtilityController } from './inventory-utility.controller';
import { InventoryCoreService } from './inventory-core.service';
import { InventorySetupService } from './inventory-setup.service';
import { InventoryItemsService } from './inventory-items.service';
import { InventoryProcurementService } from './inventory-procurement.service';
import { InventoryMovementsService } from './inventory-movements.service';
import { InventoryStockService } from './inventory-stock.service';
import { InventoryReportsService } from './inventory-reports.service';
import { InventoryService } from './inventory.service';

@Module({
  controllers: [
    InventorySetupController,
    InventoryItemsController,
    InventoryProcurementController,
    InventoryMovementsController,
    InventoryReportsController,
    InventoryUtilityController,
    InventoryDashboardController,
  ],
  providers: [
    InventoryCoreService,
    InventorySetupService,
    InventoryItemsService,
    InventoryProcurementService,
    InventoryMovementsService,
    InventoryStockService,
    InventoryReportsService,
    InventoryService,
  ],
  exports: [
    InventoryService,
    InventoryMovementsService,
    InventoryStockService,
    InventoryCoreService,
  ],
})
export class InventoryModule {}
