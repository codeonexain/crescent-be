import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateOfficeDto {
  @ApiProperty({ example: 'Head Office' })
  @IsNotEmpty()
  @IsString()
  officeName: string;

  @ApiPropertyOptional({ description: 'City name (creates/links city master if needed)' })
  @IsOptional()
  @IsString()
  cityName?: string;

  @ApiPropertyOptional({ description: 'Existing city id (alternative to cityName)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  cityId?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
