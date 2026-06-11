import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ListQuery, UserGroupUpsertInput, UserUpsertInput } from '@smart-assets/shared';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';
import { buildListArgs } from '../common/list-query';
import { PermissionsService } from '../auth/permissions.service';

const SAFE_USER_SELECT = {
  id: true,
  userId: true,
  fullName: true,
  email: true,
  designation: true,
  userType: true,
  approveLevel: true,
  photoKey: true,
  twoFactorEnabled: true,
  canModify: true,
  canDelete: true,
  isActive: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  userGroupId: true,
  departmentId: true,
  custodianId: true,
  userGroup: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  custodian: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly perms: PermissionsService,
  ) {}

  async list(q: ListQuery) {
    const args = buildListArgs(q, {
      searchable: ['userId', 'fullName', 'email', 'designation'],
      sortable: ['userId', 'fullName', 'email', 'approveLevel', 'createdAt', 'isActive'],
      defaultSort: 'userId',
    });
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({ ...args, select: SAFE_USER_SELECT }),
      this.prisma.user.count({ where: args.where }),
    ]);
    return { rows, total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string) {
    const row = await this.prisma.user.findUnique({ where: { id }, select: SAFE_USER_SELECT });
    if (!row) throw new NotFoundException('User not found');
    return row;
  }

  async create(input: UserUpsertInput, actor: AuthUser) {
    if (!input.password) throw new BadRequestException('Password is required for new users');
    try {
      const row = await this.prisma.user.create({
        data: {
          userId: input.userId,
          passwordHash: await argon2.hash(input.password),
          fullName: input.fullName,
          email: input.email,
          designation: input.designation ?? null,
          userType: input.userType,
          approveLevel: input.approveLevel,
          userGroupId: input.userGroupId,
          departmentId: input.departmentId ?? null,
          custodianId: input.custodianId ?? null,
          photoKey: input.photoKey ?? null,
          canModify: input.canModify,
          canDelete: input.canDelete,
          isActive: input.isActive,
        },
        select: SAFE_USER_SELECT,
      });
      this.audit.log({ entityType: 'User', entityId: row.id, action: 'CREATE', after: row, user: actor });
      return row;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('User ID or email already exists');
      throw e;
    }
  }

  async update(id: string, input: UserUpsertInput, actor: AuthUser) {
    const before = await this.get(id);
    const data: Prisma.UserUpdateManyMutationInput & Record<string, unknown> = {
      userId: input.userId,
      fullName: input.fullName,
      email: input.email,
      designation: input.designation ?? null,
      userType: input.userType,
      approveLevel: input.approveLevel,
      userGroupId: input.userGroupId,
      departmentId: input.departmentId ?? null,
      custodianId: input.custodianId ?? null,
      photoKey: input.photoKey ?? null,
      canModify: input.canModify,
      canDelete: input.canDelete,
      isActive: input.isActive,
      version: { increment: 1 },
    };
    if (input.password) data.passwordHash = await argon2.hash(input.password);
    const result = await this.prisma.user.updateMany({
      where: { id, version: input.version ?? before.version },
      data: data as any,
    });
    if (result.count === 0)
      throw new ConflictException('User was modified by someone else. Reload and try again.');
    const after = await this.get(id);
    this.audit.log({ entityType: 'User', entityId: id, action: 'UPDATE', before, after, user: actor });
    return after;
  }

  async deactivate(id: string, actor: AuthUser) {
    const before = await this.get(id);
    await this.prisma.user.update({ where: { id }, data: { isActive: false } });
    this.audit.log({ entityType: 'User', entityId: id, action: 'DELETE', before, user: actor });
    return { ok: true };
  }

  // ── user groups ──
  async listGroups(q: ListQuery) {
    const args = buildListArgs(q, {
      searchable: ['name', 'description'],
      sortable: ['name', 'createdAt', 'isActive'],
      defaultSort: 'name',
    });
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.userGroup.findMany({ ...args, include: { _count: { select: { users: true } } } }),
      this.prisma.userGroup.count({ where: args.where }),
    ]);
    return { rows, total, page: q.page, pageSize: q.pageSize };
  }

  async getGroup(id: string) {
    const row = await this.prisma.userGroup.findUnique({
      where: { id },
      include: { permissions: true },
    });
    if (!row) throw new NotFoundException('User group not found');
    return row;
  }

  async createGroup(input: UserGroupUpsertInput, actor: AuthUser) {
    const row = await this.prisma.userGroup.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        isActive: input.isActive,
        permissions: { create: input.permissions },
      },
      include: { permissions: true },
    });
    this.audit.log({ entityType: 'UserGroup', entityId: row.id, action: 'CREATE', after: row, user: actor });
    return row;
  }

  async updateGroup(id: string, input: UserGroupUpsertInput, actor: AuthUser) {
    const before = await this.getGroup(id);
    const result = await this.prisma.userGroup.updateMany({
      where: { id, version: input.version ?? before.version },
      data: {
        name: input.name,
        description: input.description ?? null,
        isActive: input.isActive,
        version: { increment: 1 },
      },
    });
    if (result.count === 0)
      throw new ConflictException('Group was modified by someone else. Reload and try again.');
    // replace the permission matrix atomically
    await this.prisma.$transaction([
      this.prisma.userGroupPermission.deleteMany({ where: { userGroupId: id } }),
      this.prisma.userGroupPermission.createMany({
        data: input.permissions.map((p) => ({ ...p, userGroupId: id })),
      }),
    ]);
    await this.perms.invalidate(id);
    const after = await this.getGroup(id);
    this.audit.log({ entityType: 'UserGroup', entityId: id, action: 'UPDATE', before, after, user: actor });
    return after;
  }

  groupOptions() {
    return this.prisma.userGroup.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }
}
