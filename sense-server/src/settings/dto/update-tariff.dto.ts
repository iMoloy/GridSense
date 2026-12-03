import {
  IsIn,
  IsNumber,
  IsOptional,
  Matches,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export const SUPPORTED_CURRENCIES = ['BDT', 'USD', 'EUR', 'GBP', 'INR'] as const;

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
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'peakHoursStart must be in HH:MM 24-hour format',
  })
  peakHoursStart?: string;

  @ApiPropertyOptional({ example: '22:00' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'peakHoursEnd must be in HH:MM 24-hour format',
  })
  peakHoursEnd?: string;

  @ApiPropertyOptional({ enum: SUPPORTED_CURRENCIES, example: 'BDT' })
  @IsOptional()
  @IsIn(SUPPORTED_CURRENCIES)
  currency?: string;

  @ApiPropertyOptional({ example: 0.65 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  carbonFactorKgPerKwh?: number;
}
