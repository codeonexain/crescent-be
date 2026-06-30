import { Module } from '@nestjs/common';
import { OfficesController } from './offices.controller';
import { OfficesService } from './offices.service';
import { ZonesController } from './zones.controller';
import { ZonesService } from './zones.service';
import { OrgUtilityController } from './org-utility.controller';
import { OrgUtilityService } from './org-utility.service';

@Module({
  controllers: [OfficesController, ZonesController, OrgUtilityController],
  providers: [OfficesService, ZonesService, OrgUtilityService],
  exports: [OrgUtilityService, ZonesService],
})
export class OfficesModule {}
