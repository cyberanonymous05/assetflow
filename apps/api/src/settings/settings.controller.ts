import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { labelTemplateSchema, orgSettingsSchema } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AuditService } from '../audit/audit.service';

const ORG_KEY = 'org';

@ApiTags('settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('org')
  async getOrg() {
    const row = await this.prisma.orgSetting.findUnique({ where: { key: ORG_KEY } });
    return row ? JSON.parse(row.value) : orgSettingsSchema.parse({ orgName: 'Smart Assets' });
  }

  @Put('org')
  @RequireMenu('settings', 'edit')
  async setOrg(@Body(new ZodPipe(orgSettingsSchema)) body: any, @CurrentUser() user: AuthUser) {
    const value = JSON.stringify(body);
    const row = await this.prisma.orgSetting.upsert({
      where: { key: ORG_KEY },
      create: { key: ORG_KEY, value },
      update: { value },
    });
    this.audit.log({ entityType: 'OrgSetting', entityId: ORG_KEY, action: 'UPDATE', after: body, user });
    return JSON.parse(row.value);
  }

  @Put('notifications')
  async notificationPrefs(
    @Body() body: { notifyInApp?: boolean; notifyEmail?: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(body.notifyInApp != null ? { notifyInApp: body.notifyInApp } : {}),
        ...(body.notifyEmail != null ? { notifyEmail: body.notifyEmail } : {}),
      },
    });
    return { ok: true };
  }

  // ── label templates ──

  @Get('label-templates')
  async labelTemplates() {
    const rows = await this.prisma.labelTemplateDef.findMany({ orderBy: { name: 'asc' } });
    return rows.map((r) => ({ id: r.id, ...JSON.parse(r.config) }));
  }

  @Post('label-templates')
  @RequireMenu('assets.labels', 'edit')
  async saveLabelTemplate(@Body(new ZodPipe(labelTemplateSchema)) body: any) {
    const row = await this.prisma.labelTemplateDef.upsert({
      where: { name: body.name },
      create: { name: body.name, config: JSON.stringify(body) },
      update: { config: JSON.stringify(body) },
    });
    return { id: row.id, ...body };
  }

  @Delete('label-templates/:id')
  @RequireMenu('assets.labels', 'edit')
  async deleteLabelTemplate(@Param('id') id: string) {
    await this.prisma.labelTemplateDef.delete({ where: { id } }).catch(() => null);
    return { ok: true };
  }
}
