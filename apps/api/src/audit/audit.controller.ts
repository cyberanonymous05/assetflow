import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { listQuerySchema } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from './audit.service';
import { buildListArgs } from '../common/list-query';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  /** Activity log (powering the Activity Report and audit screens) */
  @Get()
  async list(@Query() raw: Record<string, unknown>) {
    const q = listQuerySchema.parse(raw);
    const args = buildListArgs(q, {
      searchable: ['entityType', 'entityId', 'userId', 'userName'],
      sortable: ['at', 'entityType', 'action', 'userId'],
      filterable: ['entityType', 'entityId', 'action', 'userId', 'at'],
      defaultSort: 'at',
    });
    if (!q.sortBy) args.orderBy = [{ at: 'desc' }];
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany(args),
      this.prisma.auditLog.count({ where: args.where }),
    ]);
    return { rows, total, page: q.page, pageSize: q.pageSize };
  }

  @Get('discrepancies/:batchId')
  discrepancies(@Param('batchId') batchId: string) {
    return this.audit.discrepancies(batchId);
  }

  @Get(':entityType/:entityId')
  history(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.audit.historyFor(entityType, entityId);
  }
}
