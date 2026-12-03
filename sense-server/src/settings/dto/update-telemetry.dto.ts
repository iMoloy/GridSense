import {
  IsInt,
  IsNumber,
  IsOptional,
  IsUrl,
  Max,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateTelemetryDto {
  @ApiPropertyOptional({ example: 2.5 })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(10)
  zScoreThreshold?: number;

  @ApiPropertyOptional({ example: 60 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  rollupCadenceMinutes?: number;

  @ApiPropertyOptional({ example: 'https://hooks.example.com/gridsense' })
  @IsOptional()
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'webhookUrl must be a valid http or https URL' },
  )
  webhookUrl?: string;
}
