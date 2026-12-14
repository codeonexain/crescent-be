import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

export class CreateDeviceDto {
  @ApiProperty({ example: 'Tracker X1' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(256)
  deviceName: string;

  @ApiPropertyOptional({ example: '860123456789012', description: 'Deprecated: physical IMEI belongs on inventory units, not device models.' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{15}$/, { message: 'imei must be exactly 15 digits' })
  imei?: string;

  @ApiProperty({ description: 'Linked inventory item for this device model (required)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  invItemId: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
