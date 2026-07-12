import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  auditCycleCreateSchema,
  auditItemMarkSchema,
  listQuerySchema,
} from '@smart-assets/shared';
import { AuditCyclesService } from './audit-cycles.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';

@ApiTags('audit-cycles')
@ApiBearerAuth()
@Controller('audit-cycles')
export class AuditCyclesController {
  constructor(private readonly cycles: AuditCyclesService) {}

  @Get()
  @RequireMenu('scan', 'view')
  list(@Query() raw: Record<string, unknown>) {
    return this.cycles.list(listQuerySchema.parse(raw));
  }

  @Get(':id')
  @RequireMenu('scan', 'view')
  get(@Param('id') id: string) {
    return this.cycles.get(id);
  }

  @Get(':id/items')
  @RequireMenu('scan', 'view')
  items(@Param('id') id: string) {
    return this.cycles.items(id);
  }

  @Get(':id/discrepancies')
  @RequireMenu('scan', 'view')
  discrepancies(@Param('id') id: string) {
    return this.cycles.discrepancies(id);
  }

  @Post()
  @RequireMenu('scan', 'edit')
  create(
    @Body(new ZodPipe(auditCycleCreateSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cycles.create(body, user);
  }

  @Post('items/:itemId/mark')
  @RequireMenu('scan', 'view')
  mark(
    @Param('itemId') itemId: string,
    @Body(new ZodPipe(auditItemMarkSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cycles.markItem(itemId, body, user);
  }

  @Post(':id/close')
  @RequireMenu('scan', 'edit')
  close(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.cycles.close(id, user);
  }
}
