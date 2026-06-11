import { Args, Int, Query, Resolver } from '@nestjs/graphql';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssetGQL,
  AssetPage,
  DashboardKpisGQL,
  HierarchyNodeGQL,
} from './graphql.types';

/** Read-side GraphQL API (reporting/integrations). Mutations stay on REST. */
@Resolver(() => AssetGQL)
export class AssetsResolver {
  constructor(private readonly prisma: PrismaService) {}

  @Query(() => AssetPage)
  async assets(
    @Args('search', { nullable: true }) search?: string,
    @Args('status', { nullable: true }) status?: string,
    @Args('take', { type: () => Int, defaultValue: 25 }) take = 25,
    @Args('skip', { type: () => Int, defaultValue: 0 }) skip = 0,
  ): Promise<AssetPage> {
    const where: any = {};
    if (search)
      where.OR = [{ assetCode: { contains: search } }, { description: { contains: search } }];
    if (status) where.status = status;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where,
        include: { category: true, location: true, department: true, custodian: true },
        take: Math.min(take, 200),
        skip,
        orderBy: { assetCode: 'asc' },
      }),
      this.prisma.asset.count({ where }),
    ]);
    return {
      total,
      rows: rows.map((a) => ({
        id: a.id,
        assetCode: a.assetCode,
        description: a.description,
        status: a.status,
        assetType: a.assetType,
        unitPrice: Number(a.unitPrice),
        quantity: a.quantity,
        category: { id: a.category.id, name: a.category.name },
        location: { id: a.location.id, name: a.location.name },
        department: a.department ? { id: a.department.id, name: a.department.name } : null,
        custodian: a.custodian ? { id: a.custodian.id, name: a.custodian.name } : null,
        capitalisationDate: a.capitalisationDate,
      })),
    };
  }

  @Query(() => [HierarchyNodeGQL])
  categories() {
    return this.prisma.category.findMany({ where: { isActive: true }, orderBy: { level: 'asc' } });
  }

  @Query(() => [HierarchyNodeGQL])
  locations() {
    return this.prisma.location.findMany({ where: { isActive: true }, orderBy: { level: 'asc' } });
  }

  @Query(() => DashboardKpisGQL)
  async dashboardKpis(): Promise<DashboardKpisGQL> {
    const [totalAssets, pendingMovements, pendingDisposals, totalValue] = await Promise.all([
      this.prisma.asset.count({ where: { status: { not: 'DISPOSED' } } }),
      this.prisma.approvalRequest.count({ where: { type: 'MOVEMENT', status: 'PENDING' } }),
      this.prisma.approvalRequest.count({ where: { type: 'DISPOSAL', status: 'PENDING' } }),
      this.prisma.asset.aggregate({ where: { status: { not: 'DISPOSED' } }, _sum: { unitPrice: true } }),
    ]);
    return {
      totalAssets,
      pendingMovements,
      pendingDisposals,
      totalValue: Number(totalValue._sum.unitPrice ?? 0),
    };
  }
}
