import { Module } from '@nestjs/common';
import { DepartmentsController } from './departments.controller';
import { FloorsController } from './floors.controller';
import { HierarchyController } from './hierarchy.controller';
import { HierarchyService } from './hierarchy.service';
import { MetersController } from './meters.controller';

@Module({
  controllers: [
    HierarchyController,
    FloorsController,
    DepartmentsController,
    MetersController,
  ],
  providers: [HierarchyService],
  exports: [HierarchyService],
})
export class HierarchyModule {}
