/**
 * Domain enums. Prisma's sqlserver provider has no native enum type,
 * so these string literal unions are the single source of truth and the
 * DB enforces them with CHECK constraints (see migrations).
 */

export const ASSET_TYPES = ['TANGIBLE', 'INTANGIBLE'] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const REGISTER_AS = ['PARENT', 'CHILD'] as const;
export type RegisterAs = (typeof REGISTER_AS)[number];

export const ASSET_STATUSES = [
  'ACTIVE',
  'IN_MOVEMENT',
  'IN_DISPOSAL',
  'DISPOSED',
  'RETIRED',
  'CHECKED_OUT',
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const LOAN_STATUSES = ['ISSUED', 'RETURNED'] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const APPROVAL_TYPES = ['MOVEMENT', 'DISPOSAL'] as const;
export type ApprovalType = (typeof APPROVAL_TYPES)[number];

export const APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const APPROVAL_DECISIONS = ['APPROVE', 'REJECT'] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

export const AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'MOVE',
  'DISPOSE',
  'APPROVE',
  'REJECT',
  'LOGIN',
  'IMPORT',
  'SCAN',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const USER_TYPES = ['ADMIN', 'USER'] as const;
export type UserType = (typeof USER_TYPES)[number];

export const NOTIFICATION_TYPES = [
  'APPROVAL_REQUESTED',
  'APPROVAL_DECIDED',
  'WARRANTY_EXPIRY',
  'MAINTENANCE_DUE',
  'ACTIVITY_DUE',
  'IMPORT_COMPLETED',
  'REPORT_READY',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const MAINTENANCE_STATUSES = ['SCHEDULED', 'DUE', 'OVERDUE', 'DONE', 'CANCELLED'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const CUSTOM_FIELD_TYPES = ['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN'] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export const SCAN_RESULTS = ['SCANNED', 'INVALID'] as const;
export type ScanResult = (typeof SCAN_RESULTS)[number];

export const DEPRECIATION_METHODS = ['STRAIGHT_LINE', 'DECLINING_BALANCE'] as const;
export type DepreciationMethod = (typeof DEPRECIATION_METHODS)[number];

/** Category hierarchy: level 0..3 = Category, L1, L2, L3 */
export const CATEGORY_LEVELS = ['Category', 'Level 1', 'Level 2', 'Level 3'] as const;
export const CATEGORY_MAX_LEVEL = 3;

/** Location hierarchy: level 0..4 = Company, Site, Building, Floor, Room */
export const LOCATION_LEVELS = ['Company', 'Site', 'Building', 'Floor', 'Room'] as const;
export const LOCATION_MAX_LEVEL = 4;
