import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export type GroupDim = 'category' | 'location' | 'department';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async kpis() {
    const cached = await this.redis.getJson<object>('dash:kpis');
    if (cached) return cached;
    const [totalAssets, pendingMovements, pendingDisposals, totalValue] = await Promise.all([
      this.prisma.asset.count({ where: { status: { not: 'DISPOSED' } } }),
      this.prisma.approvalRequest.count({ where: { type: 'MOVEMENT', status: 'PENDING' } }),
      this.prisma.approvalRequest.count({ where: { type: 'DISPOSAL', status: 'PENDING' } }),
      this.prisma.asset.aggregate({
        where: { status: { not: 'DISPOSED' } },
        _sum: { unitPrice: true },
      }),
    ]);
    const result = {
      totalAssets,
      pendingMovements,
      pendingDisposals,
      totalValue: Number(totalValue._sum.unitPrice ?? 0),
    };
    await this.redis.setJson('dash:kpis', result, 30);
    return result;
  }

  /**
   * Asset counts grouped by a dimension. For hierarchies the roll-up level is
   * selectable (0 = top level); drill-down passes the parent node id.
   */
  async breakdown(dim: GroupDim, parentId?: string, from?: string, to?: string) {
    const dateWhere: any = {};
    if (from) dateWhere.gte = new Date(from);
    if (to) dateWhere.lte = new Date(to);
    const baseWhere: any = { status: { not: 'DISPOSED' } };
    if (from || to) baseWhere.createdAt = dateWhere;

    if (dim === 'department') {
      const grouped = await this.prisma.asset.groupBy({
        by: ['departmentId'],
        where: baseWhere,
        _count: { _all: true },
      });
      const deps = await this.prisma.department.findMany();
      const byId = new Map(deps.map((d) => [d.id, d.name]));
      return grouped
        .map((g) => ({
          id: g.departmentId ?? 'none',
          name: g.departmentId ? (byId.get(g.departmentId) ?? '?') : 'Unassigned',
          count: g._count._all,
          drillable: false,
        }))
        .sort((a, b) => b.count - a.count);
    }

    const delegate: any = dim === 'category' ? this.prisma.category : this.prisma.location;
    // children of the requested parent (or roots)
    const nodes = await delegate.findMany({
      where: { parentId: parentId ?? null, isActive: true },
    });
    const rel = dim === 'category' ? 'category' : 'location';
    const counts = await Promise.all(
      nodes.map((n: any) =>
        this.prisma.asset.count({
          where: { ...baseWhere, [rel]: { path: { startsWith: n.path } } },
        }),
      ),
    );
    return nodes
      .map((n: any, i: number) => ({
        id: n.id,
        name: n.name,
        count: counts[i],
        drillable: n.level < (dim === 'category' ? 3 : 4),
      }))
      .filter((x: any) => x.count > 0)
      .sort((a: any, b: any) => b.count - a.count);
  }

  /** Alerts widget: warranty expiry, maintenance due, activity due. */
  async alerts(warrantyDays = 30, maintenanceDays = 7) {
    const now = new Date();
    const wLimit = addDays(now, warrantyDays);
    const mLimit = addDays(now, maintenanceDays);
    const [warranty, maintenance, activity] = await Promise.all([
      this.prisma.asset.findMany({
        where: {
          status: { not: 'DISPOSED' },
          warrantyEndDate: { gte: now, lte: wLimit },
        },
        select: { id: true, assetCode: true, description: true, warrantyEndDate: true },
        orderBy: { warrantyEndDate: 'asc' },
        take: 20,
      }),
      this.prisma.maintenanceSchedule.findMany({
        where: { status: { in: ['SCHEDULED', 'DUE', 'OVERDUE'] }, dueDate: { lte: mLimit } },
        include: { asset: { select: { assetCode: true, description: true } } },
        orderBy: { dueDate: 'asc' },
        take: 20,
      }),
      this.prisma.approvalRequest.findMany({
        where: { status: 'PENDING', createdAt: { lte: addDays(now, -3) } },
        include: { maker: { select: { fullName: true } } },
        orderBy: { createdAt: 'asc' },
        take: 20,
      }),
    ]);
    return {
      warrantyExpiry: warranty,
      maintenanceDue: maintenance.map((m) => ({
        id: m.id,
        assetCode: m.asset.assetCode,
        title: m.title,
        dueDate: m.dueDate,
        status: m.status,
      })),
      activityDue: activity.map((a) => ({
        id: a.id,
        type: a.type,
        maker: a.maker.fullName,
        createdAt: a.createdAt,
        level: a.currentLevel,
      })),
    };
  }
}

function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}
