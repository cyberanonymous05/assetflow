import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ListQuery } from '@smart-assets/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';
import { buildListArgs } from '../common/list-query';
import { MasterConfig } from './masters.config';

/**
 * Generic CRUD over any flat master entity. Optimistic concurrency:
 * updates are check-and-set on `version`; a stale version returns 409
 * so the grid can prompt the user to reload.
 */
@Injectable()
export class MastersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private delegate(cfg: MasterConfig): any {
    return (this.prisma as any)[cfg.delegate];
  }

  async list(cfg: MasterConfig, q: ListQuery) {
    const args = buildListArgs(q, {
      searchable: cfg.searchable,
      sortable: cfg.sortable,
      defaultSort: 'code',
    });
    const [rows, total] = await this.prisma.$transaction([
      this.delegate(cfg).findMany({ ...args, include: cfg.include }),
      this.delegate(cfg).count({ where: args.where }),
    ]);
    return { rows, total, page: q.page, pageSize: q.pageSize };
  }

  async get(cfg: MasterConfig, id: string) {
    const row = await this.delegate(cfg).findUnique({ where: { id }, include: cfg.include });
    if (!row) throw new NotFoundException(`${cfg.entityType} not found`);
    return row;
  }

  async create(cfg: MasterConfig, data: Record<string, unknown>, user: AuthUser) {
    const { version, ...rest } = data;
    try {
      const row = await this.delegate(cfg).create({ data: rest });
      this.audit.log({ entityType: cfg.entityType, entityId: row.id, action: 'CREATE', after: row, user });
      return row;
    } catch (e) {
      this.rethrowKnown(e, cfg);
    }
  }

  async update(cfg: MasterConfig, id: string, data: Record<string, unknown>, user: AuthUser) {
    const before = await this.get(cfg, id);
    const { version, ...rest } = data;
    try {
      const result = await this.delegate(cfg).updateMany({
        where: { id, version: Number(version ?? before.version) },
        data: { ...rest, version: { increment: 1 } },
      });
      if (result.count === 0) {
        throw new ConflictException(
          `${cfg.entityType} was modified by someone else. Reload and try again.`,
        );
      }
    } catch (e) {
      this.rethrowKnown(e, cfg);
    }
    const after = await this.get(cfg, id);
    this.audit.log({ entityType: cfg.entityType, entityId: id, action: 'UPDATE', before, after, user });
    return after;
  }

  /** Soft delete: masters are referenced by assets, so we deactivate. */
  async deactivate(cfg: MasterConfig, id: string, user: AuthUser) {
    const before = await this.get(cfg, id);
    await this.delegate(cfg).update({ where: { id }, data: { isActive: false } });
    this.audit.log({ entityType: cfg.entityType, entityId: id, action: 'DELETE', before, user });
    return { ok: true };
  }

  /** Lightweight id+name list for dropdowns. */
  async options(cfg: MasterConfig) {
    return this.delegate(cfg).findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  private rethrowKnown(e: unknown, cfg: MasterConfig): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ConflictException(`A ${cfg.entityType} with this code already exists`);
    }
    throw e;
  }
}
