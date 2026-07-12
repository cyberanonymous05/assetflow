import { BadRequestException, Injectable } from '@nestjs/common';
import { ListQuery, LoanIssueInput, LoanReturnInput } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';
import { buildListArgs } from '../common/list-query';

const LOAN_INCLUDE = {
  asset: { select: { id: true, assetCode: true, description: true } },
  custodian: { select: { id: true, name: true } },
  issuedBy: { select: { userId: true, fullName: true } },
  returnedBy: { select: { userId: true, fullName: true } },
};

/**
 * Check-In/Out (asset loans). Issuing sets the asset to CHECKED_OUT;
 * returning puts it back to ACTIVE. Modernizes the legacy
 * Frm_AssetCheckInOut + IssueTools/ReceiveTools screens.
 */
@Injectable()
export class LoansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(q: ListQuery) {
    const args = buildListArgs(q, {
      searchable: ['refNo', 'workOrderNo', 'remarks'],
      sortable: ['issueDate', 'dueDate', 'returnDate', 'status', 'createdAt'],
      filterable: ['status', 'issueDate', 'dueDate'],
      defaultSort: 'issueDate',
    });
    if (!q.sortBy) args.orderBy = [{ issueDate: 'desc' }];
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.assetLoan.findMany({ ...args, include: LOAN_INCLUDE }),
      this.prisma.assetLoan.count({ where: args.where }),
    ]);
    const now = Date.now();
    return {
      rows: rows.map((l) => ({
        ...l,
        overdue: l.status === 'ISSUED' && !!l.dueDate && l.dueDate.getTime() < now,
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  async issue(input: LoanIssueInput, user: AuthUser) {
    const custodian = await this.prisma.custodian.findUnique({ where: { id: input.custodianId } });
    if (!custodian) throw new BadRequestException('Custodian not found');

    const assets = await this.prisma.asset.findMany({ where: { id: { in: input.assetIds } } });
    if (assets.length !== input.assetIds.length)
      throw new BadRequestException('One or more assets were not found');
    const blocked = assets.filter((a) => a.status !== 'ACTIVE');
    if (blocked.length)
      throw new BadRequestException(
        `Not available for check-out: ${blocked.map((a) => `${a.assetCode} (${a.status})`).join(', ')}`,
      );

    const loans = await this.prisma.$transaction(async (tx) => {
      // status-guarded so two concurrent issues of the same asset can't both win
      const taken = await tx.asset.updateMany({
        where: { id: { in: input.assetIds }, status: 'ACTIVE' },
        data: { status: 'CHECKED_OUT' },
      });
      if (taken.count !== input.assetIds.length)
        throw new BadRequestException('An asset was checked out by someone else. Refresh and retry.');
      return Promise.all(
        input.assetIds.map((assetId: string) =>
          tx.assetLoan.create({
            data: {
              assetId,
              custodianId: input.custodianId,
              issuedById: user.id,
              dueDate: input.dueDate ? new Date(input.dueDate) : null,
              expectedReturnDate: input.expectedReturnDate ? new Date(input.expectedReturnDate) : null,
              refNo: input.refNo ?? null,
              workOrderNo: input.workOrderNo ?? null,
              remarks: input.remarks ?? null,
            },
            include: LOAN_INCLUDE,
          }),
        ),
      );
    });

    for (const loan of loans) {
      this.audit.log({
        entityType: 'Asset',
        entityId: loan.assetId,
        action: 'UPDATE',
        after: { checkedOutTo: custodian.name, dueDate: input.dueDate ?? null, refNo: input.refNo ?? null },
        user,
      });
    }
    return loans;
  }

  async return(input: LoanReturnInput, user: AuthUser) {
    const loans = await this.prisma.assetLoan.findMany({
      where: { id: { in: input.loanIds }, status: 'ISSUED' },
    });
    if (!loans.length) throw new BadRequestException('No open loans in the selection');

    await this.prisma.$transaction(async (tx) => {
      await tx.assetLoan.updateMany({
        where: { id: { in: loans.map((l) => l.id) }, status: 'ISSUED' },
        data: {
          status: 'RETURNED',
          returnDate: new Date(),
          returnedById: user.id,
          ...(input.conditionNotes ? { conditionNotes: input.conditionNotes } : {}),
          ...(input.remarks ? { remarks: input.remarks } : {}),
        },
      });
      await tx.asset.updateMany({
        where: { id: { in: loans.map((l) => l.assetId) }, status: 'CHECKED_OUT' },
        data: { status: 'ACTIVE' },
      });
    });

    for (const loan of loans) {
      this.audit.log({
        entityType: 'Asset',
        entityId: loan.assetId,
        action: 'UPDATE',
        after: { checkedIn: true, loanId: loan.id },
        user,
      });
    }
    return { returned: loans.length };
  }
}
