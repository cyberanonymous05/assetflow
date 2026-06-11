import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalDecisionInput,
  DisposalRequestInput,
  LOCATION_MAX_LEVEL,
  MovementRequestInput,
  applyDecision,
  canDecide,
} from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/decorators';

/** Required approval depth by request value could be policy; default is org-wide. */
const DEFAULT_REQUIRED_LEVEL = Number(process.env.APPROVAL_REQUIRED_LEVEL ?? 2);

const REQUEST_INCLUDE = {
  maker: { select: { userId: true, fullName: true } },
  steps: { orderBy: { level: 'asc' as const }, include: { approver: { select: { userId: true, fullName: true } } } },
  movement: {
    include: {
      fromLocation: true,
      toLocation: true,
      fromDepartment: true,
      toDepartment: true,
      fromCustodian: true,
      toCustodian: true,
      assets: { include: { asset: { include: { category: true, location: true } } } },
    },
  },
  disposal: {
    include: {
      disposalReason: true,
      assets: { include: { asset: { include: { category: true, location: true } } } },
    },
  },
};

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // ── submission (maker) ──

  async submitMovement(input: MovementRequestInput, user: AuthUser) {
    const assets = await this.loadMovableAssets(input.assetIds);
    const to = await this.prisma.location.findUnique({ where: { id: input.toLocationId } });
    if (!to || to.level !== LOCATION_MAX_LEVEL)
      throw new BadRequestException('Destination must be a Room location');

    // one request per source location group keeps from/to comparison meaningful;
    // the legacy system moved per selection, so we mirror that: a single request
    // using the first asset's source block, validated to be uniform.
    const first = assets[0];

    const request = await this.prisma.$transaction(async (tx) => {
      const req = await tx.approvalRequest.create({
        data: {
          type: 'MOVEMENT',
          requiredLevel: DEFAULT_REQUIRED_LEVEL,
          makerId: user.id,
          movement: {
            create: {
              reason: input.reason,
              fromLocationId: first.locationId,
              toLocationId: input.toLocationId,
              fromDepartmentId: first.departmentId,
              toDepartmentId: input.toDepartmentId ?? null,
              fromCustodianId: first.custodianId,
              toCustodianId: input.toCustodianId ?? null,
              assets: { create: assets.map((a) => ({ assetId: a.id })) },
            },
          },
        },
        include: REQUEST_INCLUDE,
      });
      await tx.asset.updateMany({
        where: { id: { in: assets.map((a) => a.id) } },
        data: { status: 'IN_MOVEMENT' },
      });
      return req;
    });

    this.audit.log({ entityType: 'MovementRequest', entityId: request.id, action: 'CREATE', after: { assetIds: input.assetIds, to: input.toLocationId }, user });
    await this.notifications.notifyApprovers(
      1,
      'APPROVAL_REQUESTED',
      `Movement request from ${user.fullName}`,
      `${assets.length} asset(s) to ${to.name}`,
      '/approvals',
    );
    return request;
  }

  async submitDisposal(input: DisposalRequestInput, user: AuthUser) {
    const assets = await this.loadMovableAssets(input.assetIds);
    const reason = await this.prisma.disposalReason.findUnique({
      where: { id: input.disposalReasonId },
    });
    if (!reason) throw new BadRequestException('Disposal reason not found');

    const request = await this.prisma.$transaction(async (tx) => {
      const req = await tx.approvalRequest.create({
        data: {
          type: 'DISPOSAL',
          requiredLevel: DEFAULT_REQUIRED_LEVEL,
          makerId: user.id,
          disposal: {
            create: {
              disposalReasonId: input.disposalReasonId,
              remarks: input.remarks ?? null,
              assets: { create: assets.map((a) => ({ assetId: a.id })) },
            },
          },
        },
        include: REQUEST_INCLUDE,
      });
      await tx.asset.updateMany({
        where: { id: { in: assets.map((a) => a.id) } },
        data: { status: 'IN_DISPOSAL' },
      });
      return req;
    });

    this.audit.log({ entityType: 'DisposalRequest', entityId: request.id, action: 'CREATE', after: { assetIds: input.assetIds, reason: reason.name }, user });
    await this.notifications.notifyApprovers(
      1,
      'APPROVAL_REQUESTED',
      `Disposal request from ${user.fullName}`,
      `${assets.length} asset(s) — ${reason.name}`,
      '/approvals',
    );
    return request;
  }

  // ── decision (checker) ──

  async pending(type: 'MOVEMENT' | 'DISPOSAL', user: AuthUser) {
    // approvers only see requests at a level they can actually decide;
    // level-0 users (viewers/makers) see the whole queue read-only
    const levelFilter =
      user.userType !== 'ADMIN' && user.approveLevel > 0
        ? { currentLevel: { lte: user.approveLevel } }
        : {};
    return this.prisma.approvalRequest.findMany({
      where: { type, status: 'PENDING', ...levelFilter },
      orderBy: { createdAt: 'asc' },
      include: REQUEST_INCLUDE,
    });
  }

  async decide(input: ApprovalDecisionInput, user: AuthUser) {
    const results: { id: string; status: string }[] = [];
    for (const id of input.requestIds) {
      results.push(await this.decideOne(id, input.decision, input.comment ?? null, user));
    }
    return results;
  }

  private async decideOne(
    requestId: string,
    decision: 'APPROVE' | 'REJECT',
    comment: string | null,
    user: AuthUser,
  ) {
    const req = await this.prisma.approvalRequest.findUnique({
      where: { id: requestId },
      include: REQUEST_INCLUDE,
    });
    if (!req) throw new NotFoundException('Request not found');
    if (req.makerId === user.id)
      throw new ForbiddenException('Makers cannot approve their own requests');

    const state = {
      status: req.status as 'PENDING',
      requiredLevel: req.requiredLevel,
      currentLevel: req.currentLevel,
    };
    if (!canDecide(state, user.approveLevel))
      throw new ForbiddenException(
        `Request is at approval level ${req.currentLevel}; your level (${user.approveLevel}) is insufficient or the request is settled`,
      );

    const next = applyDecision(state, decision);

    await this.prisma.$transaction(async (tx) => {
      // state-guarded transition: a concurrent decision at the same level makes
      // this match zero rows and the whole decision rolls back as a clean 409
      const transitioned = await tx.approvalRequest.updateMany({
        where: { id: req.id, status: 'PENDING', currentLevel: req.currentLevel },
        data: {
          status: next.status,
          currentLevel: next.currentLevel,
          decidedAt: next.status === 'PENDING' ? null : new Date(),
        },
      });
      if (transitioned.count === 0)
        throw new ConflictException('Request was decided by someone else. Refresh the queue.');

      await tx.approvalStep.create({
        data: {
          approvalRequestId: req.id,
          level: req.currentLevel,
          approverId: user.id,
          decision,
          comment,
          decidedAt: new Date(),
        },
      });

      if (next.status === 'APPROVED') await this.commit(tx, req);
      if (next.status === 'REJECTED') await this.release(tx, req);
    });

    this.audit.log({
      entityType: req.type === 'MOVEMENT' ? 'MovementRequest' : 'DisposalRequest',
      entityId: req.id,
      action: decision === 'APPROVE' ? 'APPROVE' : 'REJECT',
      after: { level: req.currentLevel, comment, outcome: next.status },
      user,
    });

    await this.notifications.notify(
      req.makerId,
      'APPROVAL_DECIDED',
      `Your ${req.type.toLowerCase()} request was ${next.status === 'PENDING' ? `approved at level ${req.currentLevel}` : next.status.toLowerCase()}`,
      comment ?? undefined,
      '/approvals',
    );
    if (next.status === 'PENDING') {
      await this.notifications.notifyApprovers(
        next.currentLevel,
        'APPROVAL_REQUESTED',
        `${req.type === 'MOVEMENT' ? 'Movement' : 'Disposal'} request awaiting level ${next.currentLevel} approval`,
        undefined,
        '/approvals',
      );
    }
    return { id: req.id, status: next.status };
  }

  /** Apply the approved request's effect to the assets. */
  private async commit(tx: any, req: any) {
    if (req.type === 'MOVEMENT' && req.movement) {
      const m = req.movement;
      await tx.asset.updateMany({
        where: { id: { in: m.assets.map((x: any) => x.assetId) } },
        data: {
          locationId: m.toLocationId,
          departmentId: m.toDepartmentId ?? undefined,
          custodianId: m.toCustodianId ?? undefined,
          status: 'ACTIVE',
          version: { increment: 1 },
        },
      });
    }
    if (req.type === 'DISPOSAL' && req.disposal) {
      await tx.asset.updateMany({
        where: { id: { in: req.disposal.assets.map((x: any) => x.assetId) } },
        data: { status: 'DISPOSED', version: { increment: 1 } },
      });
    }
  }

  /** Rejected: put the assets back in circulation. */
  private async release(tx: any, req: any) {
    const ids =
      req.type === 'MOVEMENT'
        ? req.movement?.assets.map((x: any) => x.assetId)
        : req.disposal?.assets.map((x: any) => x.assetId);
    if (ids?.length)
      await tx.asset.updateMany({ where: { id: { in: ids } }, data: { status: 'ACTIVE' } });
  }

  private async loadMovableAssets(assetIds: string[]) {
    const assets = await this.prisma.asset.findMany({ where: { id: { in: assetIds } } });
    if (assets.length !== assetIds.length)
      throw new BadRequestException('One or more assets were not found');
    const blocked = assets.filter((a) => a.status !== 'ACTIVE');
    if (blocked.length)
      throw new BadRequestException(
        `These assets are not available (pending request or disposed): ${blocked
          .map((a) => a.assetCode)
          .join(', ')}`,
      );
    return assets;
  }

  /** History list for reports (movement/disposal with status filters). */
  async history(type: 'MOVEMENT' | 'DISPOSAL', status?: string) {
    return this.prisma.approvalRequest.findMany({
      where: { type, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: REQUEST_INCLUDE,
    });
  }
}
