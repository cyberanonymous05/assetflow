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

  async discrepancies(batchId: string) {
    const scannedAssets = await this.prisma.scanRecord.findMany({
      where: { inventoryBatchId: batchId, result: 'SCANNED' },
      distinct: ['assetId'],
      select: { assetId: true },
    });
    
    const scannedIds = scannedAssets.map(s => s.assetId).filter(id => id !== null) as string[];

    const missingAssets = await this.prisma.asset.findMany({
      where: {
        status: { not: 'DISPOSED' },
        id: { notIn: scannedIds.length > 0 ? scannedIds : undefined },
      },
      select: { id: true, assetCode: true, description: true, location: { select: { name: true } } },
    });

    const invalidScans = await this.prisma.scanRecord.findMany({
      where: { inventoryBatchId: batchId, result: 'INVALID' },
      select: { barcode: true, scannedAt: true, scannedBy: { select: { fullName: true } } },
    });

    return {
      missing: missingAssets,
      invalid: invalidScans,
    };
  }
}
