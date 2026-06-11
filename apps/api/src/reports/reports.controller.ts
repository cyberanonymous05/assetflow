import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { customReportDefSchema, reportParamsSchema } from '@smart-assets/shared';
import { ReportsService } from './reports.service';
import { ExcelService } from './excel.service';
import { ReportSchedulerService } from './report-scheduler.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly excel: ExcelService,
    private readonly prisma: PrismaService,
    private readonly scheduler: ReportSchedulerService,
  ) {}

  @Get('tree')
  @RequireMenu('reports', 'view')
  tree() {
    return this.reports.tree();
  }

  @Post('run/:key')
  @RequireMenu('reports', 'view')
  run(
    @Param('key') key: string,
    @Body(new ZodPipe(reportParamsSchema)) params: any,
    @CurrentUser() user: AuthUser,
  ) {
    this.assertReportAccess(key, user);
    return this.reports.run(key, params);
  }

  /** The users master report exposes account PII — admins only. */
  private assertReportAccess(key: string, user: AuthUser) {
    if (key === 'master.users' && user.userType !== 'ADMIN')
      throw new NotFoundException('Report not available');
  }

  @Post('export/:key')
  @RequireMenu('reports', 'view')
  async export(
    @Param('key') key: string,
    @Body(new ZodPipe(reportParamsSchema)) params: any,
    @Res() res: Response,
    @CurrentUser() user: AuthUser,
  ) {
    this.assertReportAccess(key, user);
    const result = await this.reports.run(key, { ...params, pageSize: 1000, page: 1 });
    const buf = await this.excel.fromReport(key, result);
    res
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="${key.replace(/\W+/g, '-')}.xlsx"`)
      .send(buf);
  }

  // ── custom report builder ──

  @Post('custom/run')
  @RequireMenu('reports', 'view')
  runCustom(@Body(new ZodPipe(customReportDefSchema)) def: any) {
    return this.reports.runCustom(def);
  }

  @Post('custom/export')
  @RequireMenu('reports', 'view')
  async exportCustom(@Body(new ZodPipe(customReportDefSchema)) def: any, @Res() res: Response) {
    const result = await this.reports.runCustom(def);
    const buf = await this.excel.fromReport(def.name, result);
    res
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="${def.name.replace(/\W+/g, '-')}.xlsx"`)
      .send(buf);
  }

  @Get('templates')
  @RequireMenu('reports', 'view')
  async templates(@CurrentUser() user: AuthUser) {
    return this.prisma.reportTemplate.findMany({
      where: { ownerId: user.id },
      orderBy: { updatedAt: 'desc' },
    });
  }

  @Post('templates')
  @RequireMenu('reports', 'edit')
  async saveTemplate(
    @Body(new ZodPipe(customReportDefSchema)) def: any,
    @CurrentUser() user: AuthUser,
  ) {
    const row = await this.prisma.reportTemplate.create({
      data: {
        ownerId: user.id,
        name: def.name,
        definitionJson: JSON.stringify(def),
        scheduleCron: def.schedule?.cron ?? null,
        recipients: def.schedule ? JSON.stringify(def.schedule.recipients) : null,
        scheduleEnabled: def.schedule?.enabled ?? false,
      },
    });
    await this.scheduler.reload();
    return row;
  }

  @Put('templates/:id')
  @RequireMenu('reports', 'edit')
  async updateTemplate(
    @Param('id') id: string,
    @Body(new ZodPipe(customReportDefSchema)) def: any,
    @CurrentUser() user: AuthUser,
  ) {
    const existing = await this.prisma.reportTemplate.findFirst({
      where: { id, ownerId: user.id },
    });
    if (!existing) throw new NotFoundException('Template not found');
    const row = await this.prisma.reportTemplate.update({
      where: { id },
      data: {
        name: def.name,
        definitionJson: JSON.stringify(def),
        scheduleCron: def.schedule?.cron ?? null,
        recipients: def.schedule ? JSON.stringify(def.schedule.recipients) : null,
        scheduleEnabled: def.schedule?.enabled ?? false,
      },
    });
    await this.scheduler.reload();
    return row;
  }

  @Delete('templates/:id')
  @RequireMenu('reports', 'edit')
  async deleteTemplate(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    await this.prisma.reportTemplate.deleteMany({ where: { id, ownerId: user.id } });
    await this.scheduler.reload();
    return { ok: true };
  }
}
