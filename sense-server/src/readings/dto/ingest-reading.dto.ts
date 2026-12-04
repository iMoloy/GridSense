import {
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class IngestReadingDto {
  @ApiPropertyOptional({ description: 'Meter UUID (or provide serialNumber)' })
  @IsOptional()
  @IsString()
  meterId?: string;

  @ApiPropertyOptional({ example: 'MTR-L1-01', description: 'Meter hardware serial number' })
  @IsOptional()
  @IsString()
  serialNumber?: string;

  @ApiProperty({ example: 64.5, description: 'Electricity consumed in kWh' })
  @IsNumber()
  @Min(0)
  value!: number;

  @ApiPropertyOptional({
    example: '2026-12-04T02:00:00.000Z',
    description: 'ISO-8601 timestamp (defaults to current UTC time)',
  })
  @IsOptional()
  @IsISO8601()
  timestamp?: string;
}
