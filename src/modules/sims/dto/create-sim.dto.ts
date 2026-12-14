import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateSimDto {
  @ApiProperty({ example: 'Data SIM 5G' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(256)
  simName: string;

  @ApiProperty({ description: 'Linked inventory item for this SIM catalog entry (required)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  invItemId: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
