import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { UpdateOrgDto } from './dto/update-org.dto';
import { UpdateTariffDto } from './dto/update-tariff.dto';
import { UpdateTelemetryDto } from './dto/update-telemetry.dto';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER, Role.ANALYST)
  @ApiOperation({ summary: 'Get organization configuration, tariff rates, telemetry health, and team' })
  getSettings(@CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.getSettings(user.orgId);
  }

  @Patch('org')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Update organization profile (name, industry, slug)' })
  updateOrg(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateOrgDto,
  ) {
    return this.settingsService.updateOrg(user.orgId, dto);
  }

  @Patch('tariff')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Update tariff rates, peak window, currency, and carbon factor' })
  updateTariff(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTariffDto,
  ) {
    return this.settingsService.updateTariff(user.orgId, dto);
  }

  @Patch('telemetry')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Update Z-score threshold, rollup cadence, and alert webhook URL' })
  updateTelemetry(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTelemetryDto,
  ) {
    return this.settingsService.updateTelemetry(user.orgId, dto);
  }

  @Post('telemetry/test-webhook')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Send a test webhook event to the configured dispatch URL' })
  testWebhook(@CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.testWebhook(user.orgId);
  }
}
