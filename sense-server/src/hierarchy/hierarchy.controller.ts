import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { HierarchyService } from './hierarchy.service';

@ApiTags('hierarchy')
@ApiBearerAuth()
@Controller('hierarchy')
export class HierarchyController {
  constructor(private readonly hierarchyService: HierarchyService) {}

  @Get()
  @ApiOperation({ summary: 'Get complete 5-tier enterprise asset hierarchy tree' })
  @ApiResponse({ status: 200, description: 'Campus asset hierarchy tree' })
  getHierarchy(@CurrentUser() user: AuthenticatedUser) {
    return this.hierarchyService.getCampusHierarchy(user.orgId);
  }
}
