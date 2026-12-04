import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { BuildingsService } from './buildings.service';
import { CreateBuildingDto } from './dto/create-building.dto';
import { UpdateBuildingDto } from './dto/update-building.dto';

@ApiTags('buildings')
@ApiBearerAuth()
@Controller('buildings')
export class BuildingsController {
  constructor(private readonly buildingsService: BuildingsService) {}

  @Get()
  @ApiOperation({ summary: 'List all facilities and campus buildings' })
  @ApiResponse({ status: 200, description: 'All campus buildings' })
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.buildingsService.findAll(user.orgId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get facility details with full floor and meter hierarchy' })
  @ApiResponse({ status: 200, description: 'Facility details' })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.buildingsService.findOne(id, user.orgId);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create a new building in the organization' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBuildingDto,
  ) {
    return this.buildingsService.create(user.orgId, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER)
  @ApiOperation({ summary: 'Update building metadata' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateBuildingDto,
  ) {
    return this.buildingsService.update(id, user.orgId, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Delete a building and cascade its floors, departments, and meters' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.buildingsService.remove(id, user.orgId);
  }
}
