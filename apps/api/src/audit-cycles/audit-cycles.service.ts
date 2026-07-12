import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AuditCycleCreateInput,
  AuditItemMarkInput,
  ListQuery,
} from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/decorators';
import { buildListArgs } from '../common/list-query';

const CYCLE_INCLUDE = {
  department: { select: { id: true, name: true } },
  location: { select: { id: true, name: true } },
  createdBy: { select: { id: true, fullName: true } },
  auditors: { include: { user: { select: { id: true, fullName: true } } } },
  _count: { select: { items: true } },
};

/**
 * Structured audit cycles (Screen 8). A cycle scopes a set of assets
 * (by department, location subtree, or all), assigns auditors, and each
 * asset is marked Verified / Missing / Damaged. Closing the cycle locks it
 * and flips confirmed-missing assets to LOST.
 */
@Injectable()
export class AuditCyclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(q: ListQuery) {
    const args = buildListArgs(q, {
      searchable: ['name'],
      sortable: ['createdAt', 'status', 'name', 'startDate', 'endDate'],
      filterable: ['status', 'scopeType'],
      defaultSort: 'createdAt',
    });
    if (!q.sortBy) args.orderBy = [{ createdAt: 'desc' }];
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditCycle.findMany({ ...args, include: CYCLE_INCLUDE }),
      this.prisma.auditCycle.count({ where: args.where }),
    ]);
    return { rows, total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string) {
    const cycle = await this.prisma.auditCycle.findUnique({
      where: { id },
      include: CYCLE_INCLUDE,
    });
    if (!cycle) throw new NotFoundException('Audit cycle not found');
    return cycle;
  }

  async items(id: string) {
    await this.get(id);
    return this.prisma.auditCycleItem.findMany({
      where: { auditCycleId: id },
      include: {
        asset: {
          select: {
            id: true,
            assetCode: true,
            description: true,
            status: true,
            location: { select: { name: true } },
          },
        },
        reviewedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { asset: { assetCode: 'asc' } },
    });
  }

  /** Resolve the in-scope assets and snapshot them into cycle items. */
  private async scopedAssets(input: AuditCycleCreateInput) {
    const where: any = { status: { notIn: ['DISPOSED', 'RETIRED'] } };
    if (input.scopeType === 'DEPARTMENT') {
      if (!input.departmentId) throw new BadRequestException('Department is required for a department-scoped cycle');
      where.departmentId = input.departmentId;
    } else if (input.scopeType === 'LOCATION') {
      if (!input.locationId) throw new BadRequestException('Location is required for a location-scoped cycle');
      const loc = await this.prisma.location.findUnique({ where: { id: input.locationId } });
      if (!loc) throw new BadRequestException('Location not found');
      // subtree match on the materialized path
      where.location = { path: { startsWith: loc.path } };
    }
    return this.prisma.asset.findMany({ where, select: { id: true } });
  }

  async create(input: AuditCycleCreateInput, user: AuthUser) {
    const start = new Date(input.startDate);
    const end = new Date(input.endDate);
    if (end < start) throw new BadRequestException('End date must be on or after the start date');

    const assets = await this.scopedAssets(input);
    if (assets.length === 0) throw new BadRequestException('No assets fall within the chosen scope');

    const cycle = await this.prisma.$transaction(async (tx) => {
      const c = await tx.auditCycle.create({
        data: {
          name: input.name,
          scopeType: input.scopeType,
          departmentId: input.scopeType === 'DEPARTMENT' ? input.departmentId : null,
          locationId: input.scopeType === 'LOCATION' ? input.locationId : null,
          startDate: start,
          endDate: end,
          notes: input.notes ?? null,
          createdById: user.id,
          status: 'OPEN',
        },
      });
      if (input.auditorIds.length) {
        await tx.auditCycleAuditor.createMany({
          data: input.auditorIds.map((userId) => ({ auditCycleId: c.id, userId })),
        });
      }
      await tx.auditCycleItem.createMany({
        data: assets.map((a) => ({ auditCycleId: c.id, assetId: a.id })),
      });
      return c;
    });

    this.audit.log({
      entityType: 'AuditCycle',
      entityId: cycle.id,
      action: 'CREATE',
      after: { name: cycle.name, scope: input.scopeType, assets: assets.length, auditors: input.auditorIds.length },
      user,
    });
    // notify assigned auditors
    for (const auditorId of input.auditorIds) {
      await this.notifications
        .notify(auditorId, 'ACTIVITY_DUE', `Audit assigned: ${cycle.name}`, `${assets.length} assets to verify`, '/audit')
        .catch(() => undefined);
    }
    return this.get(cycle.id);
  }

  /** Auditor marks an item Verified / Missing / Damaged. */
  async markItem(itemId: string, input: AuditItemMarkInput, user: AuthUser) {
    const item = await this.prisma.auditCycleItem.findUnique({
      where: { id: itemId },
      include: { auditCycle: { select: { status: true } }, asset: { select: { assetCode: true } } },
    });
    if (!item) throw new NotFoundException('Audit item not found');
    if (item.auditCycle.status === 'CLOSED')
      throw new BadRequestException('Cycle is closed; items can no longer be changed');

    const row = await this.prisma.auditCycleItem.update({
      where: { id: itemId },
      data: {
        result: input.result,
        notes: input.notes ?? null,
        reviewedById: user.id,
        reviewedAt: new Date(),
      },
    });
    this.audit.log({
      entityType: 'AuditCycleItem',
      entityId: itemId,
      action: 'UPDATE',
      after: { assetCode: item.asset.assetCode, result: input.result },
      user,
    });
    return row;
  }

  /** Auto-generated discrepancy report for a cycle. */
  async discrepancies(id: string) {
    const items = await this.prisma.auditCycleItem.findMany({
      where: { auditCycleId: id, result: { in: ['MISSING', 'DAMAGED'] } },
      include: {
        asset: { select: { assetCode: true, description: true, location: { select: { name: true } } } },
        reviewedBy: { select: { fullName: true } },
      },
    });
    return {
      missing: items.filter((i) => i.result === 'MISSING'),
      damaged: items.filter((i) => i.result === 'DAMAGED'),
    };
  }

  /** Lock the cycle; confirmed-missing assets become LOST. */
  async close(id: string, user: AuthUser) {
    const cycle = await this.get(id);
    if (cycle.status === 'CLOSED') throw new BadRequestException('Cycle is already closed');

    const missing = await this.prisma.auditCycleItem.findMany({
      where: { auditCycleId: id, result: 'MISSING' },
      select: { assetId: true },
    });
    const missingIds = missing.map((m) => m.assetId);

    await this.prisma.$transaction(async (tx) => {
      if (missingIds.length) {
        await tx.asset.updateMany({
          where: { id: { in: missingIds }, status: { notIn: ['DISPOSED', 'RETIRED'] } },
          data: { status: 'LOST' },
        });
      }
      await tx.auditCycle.update({
        where: { id },
        data: { status: 'CLOSED', closedAt: new Date() },
      });
    });

    this.audit.log({
      entityType: 'AuditCycle',
      entityId: id,
      action: 'UPDATE',
      after: { status: 'CLOSED', markedLost: missingIds.length },
      user,
    });
    for (const assetId of missingIds) {
      this.audit.log({ entityType: 'Asset', entityId: assetId, action: 'UPDATE', after: { status: 'LOST', reason: `audit cycle ${cycle.name}` }, user });
    }
    return { ok: true, markedLost: missingIds.length };
  }

  /** Per-asset audit history (Screen 4). */
  historyFor(assetId: string) {
    return this.prisma.auditCycleItem.findMany({
      where: { assetId },
      include: {
        auditCycle: { select: { id: true, name: true, status: true, endDate: true } },
        reviewedBy: { select: { fullName: true } },
      },
      orderBy: { auditCycle: { createdAt: 'desc' } },
    });
  }
}
