import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { categoryUpsertSchema, locationUpsertSchema } from '@smart-assets/shared';
import { HierarchyKind, HierarchyService } from './hierarchy.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AuditService } from '../audit/audit.service';

function buildController(kind: HierarchyKind, menuKey: string) {
  const schema = kind === 'category' ? categoryUpsertSchema : locationUpsertSchema;

  @ApiTags(`${kind === 'category' ? 'categories' : 'locations'}`)
  @ApiBearerAuth()
  @Controller(kind === 'category' ? 'categories' : 'locations')
  class HierarchyCtrl {
    constructor(
      readonly svc: HierarchyService,
      readonly audit: AuditService,
    ) {}

    @Get('tree')
    @RequireMenu(menuKey, 'view')
    tree(@Query('includeInactive') includeInactive?: string) {
      return this.svc.tree(kind, includeInactive === 'true');
    }

    @Get(':id')
    @RequireMenu(menuKey, 'view')
    node(@Param('id') id: string) {
      return this.svc.node(kind, id);
    }

    @Get(':id/history')
    @RequireMenu(menuKey, 'view')
    history(@Param('id') id: string) {
      return this.audit.historyFor(kind === 'category' ? 'Category' : 'Location', id);
    }

    @Post()
    @RequireMenu(menuKey, 'edit')
    create(@Body(new ZodPipe(schema)) body: any, @CurrentUser() user: AuthUser) {
      return this.svc.create(kind, body, user);
    }

    @Put(':id')
    @RequireMenu(menuKey, 'edit')
    update(
      @Param('id') id: string,
      @Body(new ZodPipe(schema.partial())) body: any,
      @CurrentUser() user: AuthUser,
    ) {
      return this.svc.update(kind, id, body, user);
    }

    @Delete(':id')
    @RequireMenu(menuKey, 'edit')
    deactivate(@Param('id') id: string, @CurrentUser() user: AuthUser) {
      return this.svc.deactivate(kind, id, user);
    }
  }
  return HierarchyCtrl;
}

export const CategoriesController = buildController('category', 'masters.categories');
export const LocationsController = buildController('location', 'masters.locations');
