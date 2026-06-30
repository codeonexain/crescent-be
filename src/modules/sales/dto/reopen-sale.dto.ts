import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { SaleStageCode } from '@prisma/client';

export class ReopenSaleDto {
  @ApiProperty({ enum: ['SALES', 'ACCOUNTS', 'OPERATIONS', 'TECHNICIAN'] })
  @IsEnum(SaleStageCode)
  stageCode: SaleStageCode;
}
