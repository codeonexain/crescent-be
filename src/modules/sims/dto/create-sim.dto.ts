import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateSimDto {
  @ApiProperty({ example: 'Data SIM 5G' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(256)
  simName: string;

  @ApiPropertyOptional({ description: 'Linked inventory item for this SIM catalog entry' })
  @IsOptional()
  @IsInt()
  @Min(1)
  invItemId?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
