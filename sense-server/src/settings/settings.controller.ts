import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { UpdateOrgDto } from './dto/update-org.dto';
import { UpdateTariffDto } from './dto/update-tariff.dto';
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
  @ApiOperation({ summary: 'Update tariff rates and carbon factor' })
  updateTariff(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTariffDto,
  ) {
    return this.settingsService.updateTariff(user.orgId, dto);
  }
}
