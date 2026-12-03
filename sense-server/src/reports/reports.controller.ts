import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  ReportExportQueryDto,
  ReportPreviewQueryDto,
} from './dto/report-query.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('preview')
  @ApiOperation({ summary: 'Compile executive energy compliance report preview from database readings' })
  getPreview(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ReportPreviewQueryDto,
  ) {
    return this.reportsService.getPreview(
      user.orgId,
      query.type || 'MONTHLY_AUDIT',
      query.period,
    );
  }

  @Get('archive')
  @ApiOperation({ summary: 'List available compiled report archives derived from database telemetry periods' })
  getArchive(@CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.getArchive(user.orgId);
  }

  @Get('export')
  @ApiOperation({ summary: 'Export compiled energy report as CSV or JSON attachment' })
  async exportReport(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ReportExportQueryDto,
    @Res() res: Response,
  ) {
    const exported = await this.reportsService.exportReport(
      user.orgId,
      query.type || 'MONTHLY_AUDIT',
      query.period,
      query.format || 'csv',
    );

    res.setHeader('Content-Type', exported.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${exported.filename}"`,
    );
    res.send(exported.content);
  }
}
