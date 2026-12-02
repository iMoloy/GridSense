import { IsIn, IsNumber, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAlertRuleDto {
  @ApiProperty({ example: 'Nanotech Cleanroom Spike Cap' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ enum: ['ORG', 'BUILDING', 'FLOOR', 'DEPT', 'DEPARTMENT', 'METER'] })
  @IsOptional()
  @IsIn(['ORG', 'BUILDING', 'FLOOR', 'DEPT', 'DEPARTMENT', 'METER'])
  scope?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scopeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scopeTargetName?: string;

  @ApiPropertyOptional({ example: 'HOURLY_CONSUMPTION' })
  @IsOptional()
  @IsString()
  metric?: string;

  @ApiPropertyOptional({ example: 'GREATER_THAN' })
  @IsOptional()
  @IsString()
  condition?: string;

  @ApiProperty({ example: 180 })
  @IsNumber()
  threshold!: number;

  @ApiPropertyOptional({ example: 'kWh' })
  @IsOptional()
  @IsString()
  unit?: string;
}
