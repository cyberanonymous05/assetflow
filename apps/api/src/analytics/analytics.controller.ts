import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { currentBookValue } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequireMenu } from '../common/decorators';
import { RedisService } from '../redis/redis.service';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Status utilization + value trend by capitalisation month + book value. */
  @Get()
  @RequireMenu('analytics', 'view')
  async analytics() {
    const cached = await this.redis.getJson<object>('analytics:summary');
    if (cached) return cached;

    const [statusGroups, assets] = await Promise.all([
      this.prisma.asset.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.asset.findMany({
        where: { status: { not: 'DISPOSED' } },
        select: { unitPrice: true, quantity: true, assetLife: true, capitalisationDate: true, assetType: true },
      }),
    ]);

    // value trend: cumulative acquisition value by capitalisation month
    const byMonth = new Map<string, number>();
    for (const a of assets) {
      if (!a.capitalisationDate) continue;
      const k = a.capitalisationDate.toISOString().slice(0, 7);
      byMonth.set(k, (byMonth.get(k) ?? 0) + Number(a.unitPrice) * a.quantity);
    }
    const months = [...byMonth.keys()].sort();
    let cum = 0;
    const valueTrend = months.map((m) => {
      cum += byMonth.get(m)!;
      return { month: m, added: +byMonth.get(m)!.toFixed(2), cumulative: +cum.toFixed(2) };
    });

    const acquisitionValue = assets.reduce((s, a) => s + Number(a.unitPrice) * a.quantity, 0);
    const bookValue = assets.reduce(
      (s, a) =>
        s +
        (a.capitalisationDate && a.assetLife
          ? currentBookValue(Number(a.unitPrice), a.assetLife, a.capitalisationDate)
          : Number(a.unitPrice)),
      0,
    );

    const result = {
      utilization: statusGroups.map((g) => ({ status: g.status, count: g._count._all })),
      byType: countBy(assets, (a) => a.assetType),
      valueTrend,
      acquisitionValue: +acquisitionValue.toFixed(2),
      bookValue: +bookValue.toFixed(2),
      depreciationToDate: +(acquisitionValue - bookValue).toFixed(2),
    };
    await this.redis.setJson('analytics:summary', result, 120);
    return result;
  }

  /** Locations with coordinates + asset counts for the map view. */
  @Get('map')
  @RequireMenu('map', 'view')
  async map() {
    const locations = await this.prisma.location.findMany({
      where: { geoLat: { not: null }, geoLng: { not: null }, isActive: true },
    });
    const counts = await Promise.all(
      locations.map((l) =>
        this.prisma.asset.count({
          where: { status: { not: 'DISPOSED' }, location: { path: { startsWith: l.path } } },
        }),
      ),
    );
    return locations.map((l, i) => ({
      id: l.id,
      name: l.name,
      level: l.level,
      lat: l.geoLat,
      lng: l.geoLng,
      assetCount: counts[i],
    }));
  }
}

function countBy<T>(xs: T[], key: (x: T) => string) {
  const m = new Map<string, number>();
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return [...m.entries()].map(([k, count]) => ({ key: k, count }));
}
