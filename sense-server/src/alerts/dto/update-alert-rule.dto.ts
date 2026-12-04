import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateAlertRuleDto {
  @ApiPropertyOptional({ example: 'Updated Surge Rule' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ example: 'HOURLY_CONSUMPTION' })
  @IsOptional()
  @IsString()
  metric?: string;

  @ApiPropertyOptional({ example: 'GREATER_THAN' })
  @IsOptional()
  @IsString()
  condition?: string;

  @ApiPropertyOptional({ example: 180 })
  @IsOptional()
  @IsNumber()
  threshold?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
