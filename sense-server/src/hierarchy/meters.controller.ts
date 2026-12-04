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
import { MeterType, Role } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateMeterDto, UpdateMeterDto } from './dto/meter.dto';
import { HierarchyService } from './hierarchy.service';

@ApiTags('meters')
@ApiBearerAuth()
@Controller('meters')
export class MetersController {
  constructor(private readonly hierarchyService: HierarchyService) {}

  @Get()
  @ApiOperation({ summary: 'List all meters in the organization' })
  @ApiQuery({ name: 'buildingId', required: false })
  @ApiQuery({ name: 'meterType', required: false, enum: MeterType })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query('buildingId') buildingId?: string,
    @Query('meterType') meterType?: MeterType,
  ) {
    return this.hierarchyService.findAllMeters(user.orgId, buildingId, meterType);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get meter detail and recent readings' })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.hierarchyService.findOneMeter(id, user.orgId);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER)
  @ApiOperation({ summary: 'Register a new sub-meter under a department' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateMeterDto,
  ) {
    return this.hierarchyService.createMeter(user.orgId, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER)
  @ApiOperation({ summary: 'Update meter configuration or active status' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateMeterDto,
  ) {
    return this.hierarchyService.updateMeter(id, user.orgId, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Delete a sub-meter and its readings' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.hierarchyService.deleteMeter(id, user.orgId);
  }
}
