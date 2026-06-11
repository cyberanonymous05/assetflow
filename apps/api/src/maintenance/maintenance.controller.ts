import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { listQuerySchema, maintenanceScheduleSchema } from '@smart-assets/shared';
import { MaintenanceService } from './maintenance.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';

@ApiTags('maintenance')
@ApiBearerAuth()
@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}

  @Get()
  @RequireMenu('assets.register', 'view')
  list(@Query() raw: Record<string, unknown>) {
    return this.maintenance.list(listQuerySchema.parse(raw));
  }

  @Post()
  @RequireMenu('assets.register', 'edit')
  create(@Body(new ZodPipe(maintenanceScheduleSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.maintenance.create(body, user);
  }

  @Post(':id/complete')
  @RequireMenu('assets.register', 'edit')
  complete(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.maintenance.complete(id, user);
  }

  @Post(':id/cancel')
  @RequireMenu('assets.register', 'edit')
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.maintenance.cancel(id, user);
  }
}
