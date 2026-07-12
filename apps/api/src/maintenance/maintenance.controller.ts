import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  listQuerySchema,
  maintenanceAssignSchema,
  maintenanceDecisionSchema,
  maintenanceRequestCreateSchema,
  maintenanceResolveSchema,
} from '@smart-assets/shared';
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

  @Get('kanban')
  @RequireMenu('assets.register', 'view')
  kanban() {
    return this.maintenance.kanban();
  }

  @Get(':id')
  @RequireMenu('assets.register', 'view')
  get(@Param('id') id: string) {
    return this.maintenance.get(id);
  }

  // Anyone with view access can raise a repair request (Employee role, Screen 7).
  @Post()
  @RequireMenu('assets.register', 'view')
  create(
    @Body(new ZodPipe(maintenanceRequestCreateSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.maintenance.create(body, user);
  }

  @Post(':id/decision')
  @RequireMenu('assets.register', 'edit')
  decide(
    @Param('id') id: string,
    @Body(new ZodPipe(maintenanceDecisionSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.maintenance.decide(id, body, user);
  }

  @Post(':id/assign')
  @RequireMenu('assets.register', 'edit')
  assign(
    @Param('id') id: string,
    @Body(new ZodPipe(maintenanceAssignSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.maintenance.assign(id, body, user);
  }

  @Post(':id/start')
  @RequireMenu('assets.register', 'edit')
  start(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.maintenance.start(id, user);
  }

  @Post(':id/resolve')
  @RequireMenu('assets.register', 'edit')
  resolve(
    @Param('id') id: string,
    @Body(new ZodPipe(maintenanceResolveSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.maintenance.resolve(id, body, user);
  }
}
