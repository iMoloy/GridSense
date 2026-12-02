import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AnalyticsService } from './analytics.service';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get org-wide dashboard telemetry overview' })
  @ApiQuery({ name: 'timeframe', required: false, example: '24h' })
  getOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Query('timeframe') timeframe?: string,
  ) {
    return this.analyticsService.getOverview(user.orgId, timeframe || '24h');
  }

  @Get('studio')
  @ApiOperation({ summary: 'Get multi-dimensional Analytics Studio matrix and projections' })
  @ApiQuery({ name: 'timeframe', required: false, example: '7d' })
  @ApiQuery({ name: 'metric', required: false, example: 'kwh' })
  getStudio(
    @CurrentUser() user: AuthenticatedUser,
    @Query('timeframe') timeframe?: string,
    @Query('metric') metric?: string,
  ) {
    return this.analyticsService.getStudio(
      user.orgId,
      timeframe || '7d',
      metric || 'kwh',
    );
  }
}
