import { BadRequestException, Injectable } from '@nestjs/common';
import { ScanSubmitInput } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';

/**
 * Physical audit scanning. Accepts batches of scans (the PWA queues offline and
 * syncs on reconnect, so client-side timestamps are preserved).
 */
@Injectable()
export class ScansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async submit(input: ScanSubmitInput, user: AuthUser) {
    const batch = await this.prisma.inventoryBatch.findUnique({
      where: { id: input.inventoryBatchId },
    });
    if (!batch || !batch.isActive) throw new BadRequestException('Inventory batch not found or inactive');

    const barcodes = input.scans.map((s) => s.barcode);
    const known = await this.prisma.assetBarcode.findMany({
      where: { value: { in: barcodes } },
      include: { asset: { select: { id: true } } },
    });
    const assetByBarcode = new Map(known.map((b) => [b.value, b.asset.id]));

    const created = await this.prisma.$transaction(
      input.scans.map((s) =>
        this.prisma.scanRecord.create({
          data: {
            inventoryBatchId: input.inventoryBatchId,
            barcode: s.barcode,
            assetId: assetByBarcode.get(s.barcode) ?? null,
            result: assetByBarcode.has(s.barcode) ? 'SCANNED' : 'INVALID',
            locationId: s.locationId ?? null,
            scannedById: user.id,
            scannedAt: new Date(s.scannedAt),
          },
        }),
      ),
    );

    this.audit.log({
      entityType: 'InventoryBatch',
      entityId: input.inventoryBatchId,
      action: 'SCAN',
      after: { scans: input.scans.length, invalid: created.filter((c) => c.result === 'INVALID').length },
      user,
    });

    return {
      submitted: created.length,
      scanned: created.filter((c) => c.result === 'SCANNED').length,
      invalid: created.filter((c) => c.result === 'INVALID').length,
    };
  }

  /** Progress summary for a batch (drives the audit mode UI). */
  async progress(inventoryBatchId: string) {
    const [scannedDistinct, invalid, totalAssets] = await Promise.all([
      this.prisma.scanRecord.findMany({
        where: { inventoryBatchId, result: 'SCANNED' },
        distinct: ['assetId'],
        select: { assetId: true },
      }),
      this.prisma.scanRecord.count({ where: { inventoryBatchId, result: 'INVALID' } }),
      this.prisma.asset.count({ where: { status: { not: 'DISPOSED' } } }),
    ]);
    return {
      scanned: scannedDistinct.length,
      invalid,
      totalAssets,
      missing: Math.max(0, totalAssets - scannedDistinct.length),
    };
  }
}
