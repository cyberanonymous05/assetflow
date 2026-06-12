/**
 * RBAC resources. A UserGroup holds a permission row per (resourceType, resourceKey).
 * MENU keys gate screens; REPORT keys gate individual reports; CATEGORY / LOCATION
 * rows carry the node id and gate data visibility by subtree.
 */

export const PERMISSION_RESOURCE_TYPES = ['MENU', 'CATEGORY', 'LOCATION', 'REPORT'] as const;
export type PermissionResourceType = (typeof PERMISSION_RESOURCE_TYPES)[number];

export const MENU_KEYS = [
  'dashboard',
  'masters.users',
  'masters.user-groups',
  'masters.categories',
  'masters.locations',
  'masters.custodians',
  'masters.departments',
  'masters.inventory-batches',
  'masters.suppliers',
  'masters.manufacturers',
  'masters.disposal-reasons',
  'assets.register',
  'assets.modify',
  'assets.labels',
  'assets.images',
  'assets.movement',
  'assets.disposal',
  'assets.checkinout',
  'assets.import',
  'approvals',
  'reports',
  'analytics',
  'map',
  'scan',
  'settings',
] as const;
export type MenuKey = (typeof MENU_KEYS)[number];

export const REPORT_KEYS = [
  'master.users',
  'master.categories',
  'master.locations',
  'master.custodians',
  'master.departments',
  'master.suppliers',
  'master.manufacturers',
  'master.disposal-reasons',
  'master.inventory-batches',
  'asset.list',
  'asset.with-image',
  'asset.value',
  'asset.categorywise',
  'asset.fixed-register',
  'asset.depreciation',
  'asset.fully-depreciated',
  'asset.timeline',
  'loan.list',
  'movement.list',
  'movement.pending',
  'disposal.list',
  'disposal.pending',
  'inventory.scanned',
  'inventory.missing',
  'inventory.invalid',
  'inventory.detailed',
  'activity.log',
  'custom',
] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];

export interface PermissionEntry {
  resourceType: PermissionResourceType;
  resourceKey: string; // MenuKey | ReportKey | category/location node id
  canView: boolean;
  canEdit: boolean;
  canApprove: boolean;
}
