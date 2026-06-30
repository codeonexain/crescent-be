import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateAccessoryDto {
  @ApiProperty({ example: 'Mounting bracket' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(256)
  accessoryName: string;

  @ApiPropertyOptional({ description: 'Linked inventory item for this accessory catalog entry' })
  @IsOptional()
  @IsInt()
  @Min(1)
  invItemId?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
