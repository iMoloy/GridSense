import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IngestReadingDto } from './ingest-reading.dto';

export class BulkIngestReadingsDto {
  @ApiProperty({ type: [IngestReadingDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => IngestReadingDto)
  readings!: IngestReadingDto[];
}
