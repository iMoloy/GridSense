import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { BuildingsService } from './buildings.service';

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
}
