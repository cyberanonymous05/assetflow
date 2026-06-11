import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PermissionEntry } from '@smart-assets/shared';

export interface SessionUser {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  userType: string;
  approveLevel: number;
  userGroupId: string;
  canModify: boolean;
  canDelete: boolean;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: SessionUser | null;
  permissions: PermissionEntry[];
  setTokens: (access: string, refresh: string, user: SessionUser) => void;
  setPermissions: (perms: PermissionEntry[]) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      permissions: [],
      setTokens: (accessToken, refreshToken, user) => set({ accessToken, refreshToken, user }),
      setPermissions: (permissions) => set({ permissions }),
      logout: () => set({ accessToken: null, refreshToken: null, user: null, permissions: [] }),
    }),
    { name: 'smart-assets-auth' },
  ),
);

/** Menu visibility helper — admins see everything. */
export function canViewMenu(key: string): boolean {
  const { user, permissions } = useAuthStore.getState();
  if (!user) return false;
  if (user.userType === 'ADMIN') return true;
  const entry = permissions.find((p) => p.resourceType === 'MENU' && p.resourceKey === key);
  return entry?.canView ?? false;
}
