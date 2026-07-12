import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  ListQuery,
  MaintenanceAssignInput,
  MaintenanceDecisionInput,
  MaintenanceRequestCreateInput,
  MaintenanceResolveInput,
} from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/decorators';
import { buildListArgs } from '../common/list-query';

const REQ_INCLUDE = {
  asset: { select: { id: true, assetCode: true, description: true, status: true } },
  raisedBy: { select: { id: true, fullName: true } },
  approvedBy: { select: { id: true, fullName: true } },
  technician: { select: { id: true, fullName: true } },
};

/**
 * Maintenance repair workflow (Screen 7).
 * PENDING → APPROVED / REJECTED → ASSIGNED → IN_PROGRESS → RESOLVED.
 * The asset flips to UNDER_MAINTENANCE on approval and back to ACTIVE on resolve.
 */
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
      searchable: ['title', 'description'],
      sortable: ['createdAt', 'status', 'priority', 'title'],
      filterable: ['status', 'priority', 'assetId'],
      defaultSort: 'createdAt',
    });
    if (!q.sortBy) args.orderBy = [{ createdAt: 'desc' }];
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.maintenanceRequest.findMany({ ...args, include: REQ_INCLUDE }),
      this.prisma.maintenanceRequest.count({ where: args.where }),
    ]);
    return { rows, total, page: q.page, pageSize: q.pageSize };
  }

  /** Board columns keyed by workflow stage. */
  async kanban() {
    const all = await this.prisma.maintenanceRequest.findMany({
      include: REQ_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    const grouped = {
      PENDING: [] as any[],
      APPROVED: [] as any[],
      IN_PROGRESS: [] as any[],
      RESOLVED: [] as any[],
      REJECTED: [] as any[],
    };
    for (const r of all) {
      if (r.status === 'PENDING') grouped.PENDING.push(r);
      else if (r.status === 'APPROVED' || r.status === 'ASSIGNED') grouped.APPROVED.push(r);
      else if (r.status === 'IN_PROGRESS') grouped.IN_PROGRESS.push(r);
      else if (r.status === 'RESOLVED') grouped.RESOLVED.push(r);
      else if (r.status === 'REJECTED') grouped.REJECTED.push(r);
    }
    return grouped;
  }

  async get(id: string) {
    const row = await this.prisma.maintenanceRequest.findUnique({
      where: { id },
      include: REQ_INCLUDE,
    });
    if (!row) throw new NotFoundException('Maintenance request not found');
    return row;
  }

  /** Any user raises a repair request; asset is unchanged until approval. */
  async create(input: MaintenanceRequestCreateInput, user: AuthUser) {
    const asset = await this.prisma.asset.findUnique({ where: { id: input.assetId } });
    if (!asset) throw new BadRequestException('Asset not found');

    const row = await this.prisma.maintenanceRequest.create({
      data: {
        assetId: input.assetId,
        title: input.title,
        description: input.description,
        priority: input.priority,
        photoKey: input.photoKey ?? null,
        raisedById: user.id,
        status: 'PENDING',
      },
      include: REQ_INCLUDE,
    });

    this.audit.log({
      entityType: 'MaintenanceRequest',
      entityId: row.id,
      action: 'CREATE',
      after: { assetCode: asset.assetCode, title: row.title, priority: row.priority },
      user,
    });
    // notify asset managers / approvers
    await this.notifications
      .notifyApprovers(1, 'MAINTENANCE_REQUESTED', `Maintenance requested: ${asset.assetCode}`, row.title, '/maintenance')
      .catch(() => undefined);
    return row;
  }

  /** Asset Manager decision. APPROVE → asset UNDER_MAINTENANCE. REJECT → closed. */
  async decide(id: string, input: MaintenanceDecisionInput, user: AuthUser) {
    const req = await this.get(id);
    if (req.status !== 'PENDING')
      throw new BadRequestException(`Request is ${req.status}; only PENDING requests can be decided`);

    if (input.decision === 'REJECT') {
      const row = await this.prisma.maintenanceRequest.update({
        where: { id },
        data: {
          status: 'REJECTED',
          approvedById: user.id,
          approvalNote: input.note ?? null,
          decidedAt: new Date(),
        },
        include: REQ_INCLUDE,
      });
      this.audit.log({ entityType: 'MaintenanceRequest', entityId: id, action: 'REJECT', after: { note: input.note }, user });
      await this.notifications
        .notify(req.raisedBy.id, 'MAINTENANCE_REJECTED', `Maintenance rejected: ${req.asset.assetCode}`, input.note ?? undefined, '/maintenance')
        .catch(() => undefined);
      return row;
    }

    // APPROVE: flip asset to UNDER_MAINTENANCE, guarded so a disposed/checked-out
    // asset can't silently change state.
    const row = await this.prisma.$transaction(async (tx) => {
      const flipped = await tx.asset.updateMany({
        where: { id: req.assetId, status: { in: ['ACTIVE', 'CHECKED_OUT'] } },
        data: { status: 'UNDER_MAINTENANCE' },
      });
      if (flipped.count === 0)
        throw new BadRequestException(`Asset ${req.asset.assetCode} is ${req.asset.status} and cannot enter maintenance`);
      return tx.maintenanceRequest.update({
        where: { id },
        data: {
          status: 'APPROVED',
          approvedById: user.id,
          approvalNote: input.note ?? null,
          decidedAt: new Date(),
        },
        include: REQ_INCLUDE,
      });
    });

    this.audit.log({ entityType: 'MaintenanceRequest', entityId: id, action: 'APPROVE', after: { assetStatus: 'UNDER_MAINTENANCE' }, user });
    this.audit.log({ entityType: 'Asset', entityId: req.assetId, action: 'UPDATE', after: { status: 'UNDER_MAINTENANCE', reason: 'maintenance approved' }, user });
    await this.notifications
      .notify(req.raisedBy.id, 'MAINTENANCE_APPROVED', `Maintenance approved: ${req.asset.assetCode}`, req.title, '/maintenance')
      .catch(() => undefined);
    return row;
  }

  /** Assign a technician; APPROVED → ASSIGNED. */
  async assign(id: string, input: MaintenanceAssignInput, user: AuthUser) {
    const req = await this.get(id);
    if (req.status !== 'APPROVED' && req.status !== 'ASSIGNED')
      throw new BadRequestException('Only approved requests can be assigned');
    const tech = await this.prisma.user.findUnique({ where: { id: input.technicianId } });
    if (!tech) throw new BadRequestException('Technician not found');

    const row = await this.prisma.maintenanceRequest.update({
      where: { id },
      data: { technicianId: input.technicianId, status: 'ASSIGNED' },
      include: REQ_INCLUDE,
    });
    this.audit.log({ entityType: 'MaintenanceRequest', entityId: id, action: 'UPDATE', after: { technician: tech.fullName }, user });
    await this.notifications
      .notify(input.technicianId, 'MAINTENANCE_ASSIGNED', `Assigned to you: ${req.asset.assetCode}`, req.title, '/maintenance')
      .catch(() => undefined);
    return row;
  }

  /** Technician starts work; ASSIGNED/APPROVED → IN_PROGRESS. */
  async start(id: string, user: AuthUser) {
    const req = await this.get(id);
    if (!['APPROVED', 'ASSIGNED'].includes(req.status))
      throw new BadRequestException('Request must be approved/assigned before work starts');
    const row = await this.prisma.maintenanceRequest.update({
      where: { id },
      data: { status: 'IN_PROGRESS', startedAt: new Date() },
      include: REQ_INCLUDE,
    });
    this.audit.log({ entityType: 'MaintenanceRequest', entityId: id, action: 'UPDATE', after: { status: 'IN_PROGRESS' }, user });
    return row;
  }

  /** Resolve; asset reverts to ACTIVE. */
  async resolve(id: string, input: MaintenanceResolveInput, user: AuthUser) {
    const req = await this.get(id);
    if (['RESOLVED', 'REJECTED', 'PENDING'].includes(req.status))
      throw new BadRequestException(`Cannot resolve a ${req.status} request`);

    const row = await this.prisma.$transaction(async (tx) => {
      await tx.asset.updateMany({
        where: { id: req.assetId, status: 'UNDER_MAINTENANCE' },
        data: { status: 'ACTIVE' },
      });
      return tx.maintenanceRequest.update({
        where: { id },
        data: { status: 'RESOLVED', resolvedAt: new Date(), resolution: input.resolution ?? null },
        include: REQ_INCLUDE,
      });
    });

    this.audit.log({ entityType: 'MaintenanceRequest', entityId: id, action: 'UPDATE', after: { status: 'RESOLVED' }, user });
    this.audit.log({ entityType: 'Asset', entityId: req.assetId, action: 'UPDATE', after: { status: 'ACTIVE', reason: 'maintenance resolved' }, user });
    await this.notifications
      .notify(req.raisedBy.id, 'MAINTENANCE_RESOLVED', `Maintenance resolved: ${req.asset.assetCode}`, input.resolution ?? undefined, '/maintenance')
      .catch(() => undefined);
    return row;
  }

  /** Per-asset maintenance history (Screen 4). */
  historyFor(assetId: string) {
    return this.prisma.maintenanceRequest.findMany({
      where: { assetId },
      include: REQ_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }
}
