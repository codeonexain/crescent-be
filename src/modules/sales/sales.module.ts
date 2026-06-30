import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { OfficesModule } from '../offices/offices.module';
import { SalesController } from './sales.controller';
import { SalesInventoryService } from './sales-inventory.service';
import { SalesService } from './sales.service';

@Module({
  imports: [InventoryModule, OfficesModule],
  controllers: [SalesController],
  providers: [SalesService, SalesInventoryService],
  exports: [SalesService],
})
export class SalesModule {}
