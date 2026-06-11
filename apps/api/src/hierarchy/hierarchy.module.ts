import { Module } from '@nestjs/common';
import { CategoriesController, LocationsController } from './hierarchy.controller';
import { HierarchyService } from './hierarchy.service';

@Module({
  controllers: [CategoriesController, LocationsController],
  providers: [HierarchyService],
  exports: [HierarchyService],
})
export class HierarchyModule {}
