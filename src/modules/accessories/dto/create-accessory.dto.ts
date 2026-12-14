import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateAccessoryDto {
  @ApiProperty({ example: 'Mounting bracket' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(256)
  accessoryName: string;

  @ApiProperty({ description: 'Linked inventory item for this accessory catalog entry (required)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  invItemId: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
