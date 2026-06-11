import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MENU_PERMISSION } from '../common/decorators';
import { PermissionsService } from './permissions.service';

/** Enforces @RequireMenu(...) against the caller's user-group permission matrix. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly perms: PermissionsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<{ key: string; mode: 'view' | 'edit' | 'approve' }>(
      MENU_PERMISSION,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!meta) return true;
    if (ctx.getType<string>() === 'graphql') return true; // GraphQL is read-only; JWT guard applies

    const req = ctx.switchToHttp().getRequest();
    const user = req.user;
    if (!user) return false;
    if (user.userType === 'ADMIN') return true;

    const ok = await this.perms.hasMenu(user.userGroupId, meta.key, meta.mode);
    if (!ok) throw new ForbiddenException(`Missing ${meta.mode} permission for ${meta.key}`);
    return true;
  }
}
