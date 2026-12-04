import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AlertsService } from './alerts.service';
import { CreateAlertRuleDto } from './dto/create-alert-rule.dto';
import { UpdateAlertRuleDto } from './dto/update-alert-rule.dto';
import { UpdateAlertStatusDto } from './dto/update-alert-status.dto';

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get('events')
  @ApiOperation({ summary: 'Get active and historical alert events' })
  @ApiQuery({ name: 'status', required: false, example: 'NEW' })
  @ApiQuery({ name: 'severity', required: false, example: 'CRITICAL' })
  findAllEvents(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
  ) {
    return this.alertsService.findAllEvents(user.orgId, status, severity);
  }

  @Patch('events/:id/status')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER, Role.ANALYST)
  @ApiOperation({ summary: 'Update alert event status (ACKNOWLEDGE or RESOLVE)' })
  updateEventStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateAlertStatusDto,
  ) {
    return this.alertsService.updateEventStatus(user.orgId, user.id, id, dto.status);
  }

  @Get('rules')
  @ApiOperation({ summary: 'Get configured threshold and anomaly rules' })
  findAllRules(@CurrentUser() user: AuthenticatedUser) {
    return this.alertsService.findAllRules(user.orgId);
  }

  @Post('rules')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER)
  @ApiOperation({ summary: 'Create new alert rule' })
  createRule(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAlertRuleDto,
  ) {
    return this.alertsService.createRule(user.orgId, dto);
  }

  @Patch('rules/:id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER)
  @ApiOperation({ summary: 'Update or toggle an alert rule' })
  updateRule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateAlertRuleDto,
  ) {
    return this.alertsService.updateRule(user.orgId, id, dto);
  }

  @Delete('rules/:id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Delete an alert rule' })
  deleteRule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.alertsService.deleteRule(user.orgId, id);
  }
}
