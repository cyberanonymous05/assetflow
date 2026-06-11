import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ListQuery, MaintenanceScheduleInput } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/decorators';
import { buildListArgs } from '../common/list-query';

@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(q: ListQuery) {
    const args = buildListArgs(q, {
      searchable: ['title'],
      sortable: ['dueDate', 'status', 'title', 'createdAt'],
      filterable: ['status', 'dueDate'],
      defaultSort: 'dueDate',
    });
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.maintenanceSchedule.findMany({
        ...args,
        include: { asset: { select: { id: true, assetCode: true, description: true } } },
      }),
      this.prisma.maintenanceSchedule.count({ where: args.where }),
    ]);
    return { rows, total, page: q.page, pageSize: q.pageSize };
  }

  async create(input: MaintenanceScheduleInput, user: AuthUser) {
    const row = await this.prisma.maintenanceSchedule.create({
      data: {
        assetId: input.assetId,
        title: input.title,
        dueDate: new Date(input.dueDate),
        intervalDays: input.intervalDays,
        notes: input.notes ?? null,
      },
    });
    this.audit.log({ entityType: 'MaintenanceSchedule', entityId: row.id, action: 'CREATE', after: row, user });
    return row;
  }

  async complete(id: string, user: AuthUser) {
    const row = await this.prisma.maintenanceSchedule.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Schedule not found');
    await this.prisma.maintenanceSchedule.update({
      where: { id },
      data: { status: 'DONE', lastDoneAt: new Date() },
    });
    // recurring: spawn the next occurrence
    if (row.intervalDays > 0) {
      const next = new Date(row.dueDate);
      next.setDate(next.getDate() + row.intervalDays);
      await this.prisma.maintenanceSchedule.create({
        data: {
          assetId: row.assetId,
          title: row.title,
          dueDate: next,
          intervalDays: row.intervalDays,
          notes: row.notes,
        },
      });
    }
    this.audit.log({ entityType: 'MaintenanceSchedule', entityId: id, action: 'UPDATE', after: { completed: true }, user });
    return { ok: true };
  }

  async cancel(id: string, user: AuthUser) {
    await this.prisma.maintenanceSchedule.update({ where: { id }, data: { status: 'CANCELLED' } });
    this.audit.log({ entityType: 'MaintenanceSchedule', entityId: id, action: 'UPDATE', after: { cancelled: true }, user });
    return { ok: true };
  }

  /** Nightly: flag due/overdue maintenance and expiring warranties; notify admins. */
  @Cron(CronExpression.EVERY_DAY_AT_7AM)
  async dailyAlerts() {
    try {
      const now = new Date();
      await this.prisma.maintenanceSchedule.updateMany({
        where: { status: 'SCHEDULED', dueDate: { lte: now } },
        data: { status: 'OVERDUE' },
      });
      const soon = new Date(now);
      soon.setDate(soon.getDate() + 7);
      await this.prisma.maintenanceSchedule.updateMany({
        where: { status: 'SCHEDULED', dueDate: { lte: soon } },
        data: { status: 'DUE' },
      });

      const due = await this.prisma.maintenanceSchedule.count({
        where: { status: { in: ['DUE', 'OVERDUE'] } },
      });
      const expiring = await this.prisma.asset.count({
        where: {
          status: { not: 'DISPOSED' },
          warrantyEndDate: { gte: now, lte: addDays(now, 30) },
        },
      });
      if (due || expiring) {
        const admins = await this.prisma.user.findMany({
          where: { userType: 'ADMIN', isActive: true },
          select: { id: true },
        });
        for (const a of admins) {
          if (due)
            await this.notifications.notify(a.id, 'MAINTENANCE_DUE', `${due} maintenance task(s) due or overdue`, undefined, '/maintenance');
          if (expiring)
            await this.notifications.notify(a.id, 'WARRANTY_EXPIRY', `${expiring} asset warranties expire within 30 days`, undefined, '/reports');
        }
      }
    } catch (e: any) {
      this.logger.warn(`daily alerts failed: ${e.message}`);
    }
  }
}

function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}
