import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export interface AuthUser {
  id: string;
  userId: string; // login name
  fullName: string;
  email: string;
  userType: string;
  role: string;
  approveLevel: number;
  userGroupId: string;
  canModify: boolean;
  canDelete: boolean;
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest();
  return req.user;
});

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Gate a route on a MENU permission key (view by default, edit when `edit`). */
export const MENU_PERMISSION = 'menuPermission';
export const RequireMenu = (key: string, mode: 'view' | 'edit' | 'approve' = 'view') =>
  SetMetadata(MENU_PERMISSION, { key, mode });
