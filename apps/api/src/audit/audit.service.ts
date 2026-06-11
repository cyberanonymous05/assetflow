import { Injectable, Logger } from '@nestjs/common';
import { AuditAction } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';

const MAX_JSON = 30000; // keep audit payloads bounded

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Fire-and-forget write; auditing must never fail the business operation. */
  log(params: {
    entityType: string;
    entityId?: string | null;
    action: AuditAction;
    before?: unknown;
    after?: unknown;
    user?: Pick<AuthUser, 'userId' | 'fullName'> | null;
  }) {
    const trunc = (v: unknown) => {
      if (v == null) return null;
      const s = JSON.stringify(v);
      return s.length > MAX_JSON ? s.slice(0, MAX_JSON) : s;
    };
    this.prisma.auditLog
      .create({
        data: {
          entityType: params.entityType,
          entityId: params.entityId ?? null,
          action: params.action,
          beforeJson: trunc(params.before),
          afterJson: trunc(params.after),
          userId: params.user?.userId ?? null,
          userName: params.user?.fullName ?? null,
        },
      })
      .catch((e) => this.logger.warn(`audit write failed: ${e.message}`));
  }

  async historyFor(entityType: string, entityId: string) {
    return this.prisma.auditLog.findMany({
      where: { entityType, entityId },
      orderBy: { at: 'desc' },
      take: 100,
    });
  }
}
