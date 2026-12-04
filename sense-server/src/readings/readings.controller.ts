import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { BulkIngestReadingsDto } from './dto/bulk-ingest-readings.dto';
import { IngestReadingDto } from './dto/ingest-reading.dto';
import { QueryReadingsDto } from './dto/query-readings.dto';
import { IotOrJwtGuard, TelemetryRequest } from './guards/iot-or-jwt.guard';
import { ReadingsService } from './readings.service';

@ApiTags('readings')
@Controller('readings')
export class ReadingsController {
  constructor(private readonly readingsService: ReadingsService) {}

  @ApiBearerAuth()
  @Get()
  @ApiOperation({ summary: 'Query meter time-series readings for the organization' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryReadingsDto,
  ) {
    return this.readingsService.findReadings(user.orgId, query);
  }

  @Public()
  @UseGuards(IotOrJwtGuard)
  @ApiBearerAuth()
  @ApiHeader({
    name: 'x-iot-token',
    required: false,
    description: 'IoT gateway ingestion token (alternative to Bearer auth)',
  })
  @Post()
  @ApiOperation({ summary: 'Ingest a single meter reading and run real-time anomaly checks' })
  ingestSingle(
    @Body() dto: IngestReadingDto,
    @Req() req: TelemetryRequest,
  ) {
    return this.readingsService.ingestSingle(dto, req.user?.orgId);
  }

  @Public()
  @UseGuards(IotOrJwtGuard)
  @ApiBearerAuth()
  @ApiHeader({
    name: 'x-iot-token',
    required: false,
    description: 'IoT gateway ingestion token (alternative to Bearer auth)',
  })
  @Post('bulk')
  @ApiOperation({ summary: 'Ingest a batch of up to 5,000 meter readings and evaluate anomaly rules' })
  ingestBulk(
    @Body() dto: BulkIngestReadingsDto,
    @Req() req: TelemetryRequest,
  ) {
    return this.readingsService.ingestBulk(dto, req.user?.orgId);
  }
}
