import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateTariffDto {
  @ApiPropertyOptional({ example: 8.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  peakRatePerKwh?: number;

  @ApiPropertyOptional({ example: 6.2 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  offPeakRatePerKwh?: number;

  @ApiPropertyOptional({ example: '18:00' })
  @IsOptional()
  @IsString()
  peakHoursStart?: string;

  @ApiPropertyOptional({ example: '22:00' })
  @IsOptional()
  @IsString()
  peakHoursEnd?: string;

  @ApiPropertyOptional({ example: 'BDT' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ example: 0.65 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  carbonFactorKgPerKwh?: number;
}
