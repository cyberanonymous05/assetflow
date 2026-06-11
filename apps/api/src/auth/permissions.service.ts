import { Injectable } from '@nestjs/common';
import { PermissionEntry } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

const CACHE_TTL = 60; // seconds

@Injectable()
export class PermissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async permissionsForGroup(userGroupId: string): Promise<PermissionEntry[]> {
    const cacheKey = `perms:${userGroupId}`;
    const cached = await this.redis.getJson<PermissionEntry[]>(cacheKey);
    if (cached) return cached;
    const rows = await this.prisma.userGroupPermission.findMany({ where: { userGroupId } });
    const entries = rows.map((r) => ({
      resourceType: r.resourceType as PermissionEntry['resourceType'],
      resourceKey: r.resourceKey,
      canView: r.canView,
      canEdit: r.canEdit,
      canApprove: r.canApprove,
    }));
    await this.redis.setJson(cacheKey, entries, CACHE_TTL);
    return entries;
  }

  async invalidate(userGroupId: string) {
    await this.redis.del(`perms:${userGroupId}`);
  }

  async hasMenu(
    userGroupId: string,
    key: string,
    mode: 'view' | 'edit' | 'approve',
  ): Promise<boolean> {
    const perms = await this.permissionsForGroup(userGroupId);
    const entry = perms.find((p) => p.resourceType === 'MENU' && p.resourceKey === key);
    if (!entry) return false;
    if (mode === 'view') return entry.canView;
    if (mode === 'edit') return entry.canEdit;
    return entry.canApprove;
  }
}
