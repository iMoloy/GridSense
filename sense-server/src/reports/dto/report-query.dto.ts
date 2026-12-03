import { IsIn, IsOptional, Matches } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export const REPORT_TYPES = [
  'MONTHLY_AUDIT',
  'PEAK_TARIFF',
  'CARBON_COMPLIANCE',
  'DEPARTMENT_INVOICE',
] as const;

export type ReportTypeValue = (typeof REPORT_TYPES)[number];

export class ReportPreviewQueryDto {
  @ApiPropertyOptional({
    enum: REPORT_TYPES,
    default: 'MONTHLY_AUDIT',
  })
  @IsOptional()
  @IsIn(REPORT_TYPES)
  type?: ReportTypeValue;

  @ApiPropertyOptional({
    example: '2026-11',
    description: 'Period in YYYY-MM or YYYY-Q[1-4] format',
  })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2]|Q[1-4])$/, {
    message: 'period must be in YYYY-MM or YYYY-Q[1-4] format',
  })
  period?: string;
}

export class ReportExportQueryDto extends ReportPreviewQueryDto {
  @ApiPropertyOptional({
    enum: ['csv', 'json'],
    default: 'csv',
  })
  @IsOptional()
  @IsIn(['csv', 'json'])
  format?: 'csv' | 'json';
}
