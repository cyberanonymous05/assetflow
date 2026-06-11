import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DashboardService, GroupDim } from './dashboard.service';
import { RequireMenu } from '../common/decorators';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('kpis')
  @RequireMenu('dashboard', 'view')
  kpis() {
    return this.dashboard.kpis();
  }

  @Get('breakdown')
  @RequireMenu('dashboard', 'view')
  breakdown(
    @Query('dim') dim: GroupDim = 'category',
    @Query('parentId') parentId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.dashboard.breakdown(dim, parentId || undefined, from, to);
  }

  @Get('alerts')
  @RequireMenu('dashboard', 'view')
  alerts(@Query('warrantyDays') wd?: string, @Query('maintenanceDays') md?: string) {
    return this.dashboard.alerts(wd ? Number(wd) : 30, md ? Number(md) : 7);
  }
}
