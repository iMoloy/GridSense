import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateFloorDto, UpdateFloorDto } from './dto/floor.dto';
import { HierarchyService } from './hierarchy.service';

@ApiTags('floors')
@ApiBearerAuth()
@Controller('floors')
export class FloorsController {
  constructor(private readonly hierarchyService: HierarchyService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER)
  @ApiOperation({ summary: 'Create a floor inside a building' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFloorDto,
  ) {
    return this.hierarchyService.createFloor(user.orgId, dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.BUILDING_MANAGER)
  @ApiOperation({ summary: 'Update a floor name or level' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateFloorDto,
  ) {
    return this.hierarchyService.updateFloor(id, user.orgId, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Delete a floor and cascade its departments and meters' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.hierarchyService.deleteFloor(id, user.orgId);
  }
}
