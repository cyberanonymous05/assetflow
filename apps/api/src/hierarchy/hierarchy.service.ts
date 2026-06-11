import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CATEGORY_MAX_LEVEL, LOCATION_MAX_LEVEL } from '@smart-assets/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';

export type HierarchyKind = 'category' | 'location';

/**
 * Shared tree logic for the Category (4-level) and Location (5-level) masters.
 * Nodes carry a materialized `path` ('/rootId/.../selfId') so any-level subtree
 * filters compile to a single `path startsWith` predicate.
 */
@Injectable()
export class HierarchyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private delegate(kind: HierarchyKind): any {
    return kind === 'category' ? this.prisma.category : this.prisma.location;
  }

  private maxLevel(kind: HierarchyKind) {
    return kind === 'category' ? CATEGORY_MAX_LEVEL : LOCATION_MAX_LEVEL;
  }

  private entityType(kind: HierarchyKind) {
    return kind === 'category' ? 'Category' : 'Location';
  }

  /** Full tree (sized for master data: thousands of nodes, loaded once and cached client-side). */
  async tree(kind: HierarchyKind, includeInactive = false) {
    const rows = await this.delegate(kind).findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ level: 'asc' }, { name: 'asc' }],
    });
    const byId = new Map<string, any>();
    const roots: any[] = [];
    for (const r of rows) byId.set(r.id, { ...r, children: [] });
    for (const r of rows) {
      const node = byId.get(r.id);
      if (r.parentId && byId.has(r.parentId)) byId.get(r.parentId).children.push(node);
      else roots.push(node);
    }
    return roots;
  }

  async node(kind: HierarchyKind, id: string) {
    const row = await this.delegate(kind).findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`${this.entityType(kind)} node not found`);
    return row;
  }

  async create(
    kind: HierarchyKind,
    data: { code: string; name: string; parentId?: string | null; assetLife?: number | null; geoLat?: number | null; geoLng?: number | null; isActive?: boolean },
    user: AuthUser,
  ) {
    let level = 0;
    let parentPath: string | null = null;
    if (data.parentId) {
      const parent = await this.node(kind, data.parentId);
      level = parent.level + 1;
      parentPath = parent.path;
      if (level > this.maxLevel(kind))
        throw new BadRequestException(
          `${this.entityType(kind)} hierarchy is limited to ${this.maxLevel(kind) + 1} levels`,
        );
    }
    try {
      // create + path stamp in one transaction so no 'pending' path can leak
      const withPath = await this.prisma.$transaction(async (tx) => {
        const delegate: any = kind === 'category' ? tx.category : tx.location;
        const created = await delegate.create({
          data: {
            code: data.code,
            name: data.name,
            parentId: data.parentId ?? null,
            level,
            path: 'pending',
            ...(kind === 'category' ? { assetLife: data.assetLife ?? null } : {}),
            ...(kind === 'location' ? { geoLat: data.geoLat ?? null, geoLng: data.geoLng ?? null } : {}),
            isActive: data.isActive ?? true,
          },
        });
        return delegate.update({
          where: { id: created.id },
          data: { path: `${parentPath ?? ''}/${created.id}` },
        });
      });
      this.audit.log({ entityType: this.entityType(kind), entityId: withPath.id, action: 'CREATE', after: withPath, user });
      return withPath;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('A sibling with this code already exists');
      throw e;
    }
  }

  async update(
    kind: HierarchyKind,
    id: string,
    data: { code?: string; name?: string; assetLife?: number | null; geoLat?: number | null; geoLng?: number | null; isActive?: boolean; version?: number },
    user: AuthUser,
  ) {
    const before = await this.node(kind, id);
    const { version, ...rest } = data;
    // parent moves are intentionally unsupported: assets reference leaf nodes and
    // legacy data has no notion of re-parenting; recreate the node instead.
    const result = await this.delegate(kind).updateMany({
      where: { id, version: Number(version ?? before.version) },
      data: { ...rest, version: { increment: 1 } },
    });
    if (result.count === 0)
      throw new ConflictException('Node was modified by someone else. Reload and try again.');
    const after = await this.node(kind, id);
    this.audit.log({ entityType: this.entityType(kind), entityId: id, action: 'UPDATE', before, after, user });
    return after;
  }

  async deactivate(kind: HierarchyKind, id: string, user: AuthUser) {
    const node = await this.node(kind, id);
    // deactivate the whole subtree so children don't dangle
    await this.delegate(kind).updateMany({
      where: { path: { startsWith: node.path } },
      data: { isActive: false },
    });
    this.audit.log({ entityType: this.entityType(kind), entityId: id, action: 'DELETE', before: node, user });
    return { ok: true };
  }

  /** ids (any level) -> paths, for subtree filtering of assets/reports */
  async pathsFor(kind: HierarchyKind, ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    const rows = await this.delegate(kind).findMany({
      where: { id: { in: ids } },
      select: { path: true },
    });
    return rows.map((r: { path: string }) => r.path);
  }

  /** Prisma `where` clause matching assets under any of the given subtree ids. */
  async subtreeWhere(kind: HierarchyKind, ids: string[] | undefined) {
    if (!ids?.length) return undefined;
    const paths = await this.pathsFor(kind, ids);
    if (!paths.length) return undefined;
    const rel = kind === 'category' ? 'category' : 'location';
    return { [rel]: { OR: paths.map((p) => ({ path: { startsWith: p } })) } };
  }
}
