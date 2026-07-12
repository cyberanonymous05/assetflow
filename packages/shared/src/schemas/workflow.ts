import { z } from 'zod';

export const movementRequestSchema = z.object({
  assetIds: z.array(z.string().uuid()).min(1, 'Select at least one asset'),
  toLocationId: z.string().uuid({ message: 'Destination room is required' }),
  toDepartmentId: z.string().uuid().optional().nullable(),
  toCustodianId: z.string().uuid().optional().nullable(),
  expectedReturnDate: z.string().datetime().optional().nullable(),
  reason: z.string().min(1, 'Movement reason is required').max(500),
});
export type MovementRequestInput = z.infer<typeof movementRequestSchema>;

export const maintenanceSchema = z.object({
  assetIds: z.array(z.string().uuid()).min(1, 'Select at least one asset'),
  toLocationId: z.string().uuid({ message: 'Destination room is required' }),
  toDepartmentId: z.string().uuid().optional().nullable(),
  toCustodianId: z.string().uuid().optional().nullable(),
  reason: z.string().min(1, 'Movement reason is required').max(500),
});
export type MaintenanceInput = z.infer<typeof maintenanceSchema>;

export const resourceBookingSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string().min(1, 'Title is required'),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  userId: z.string().uuid(),
});
export type ResourceBookingInput = z.infer<typeof resourceBookingSchema>;

export const disposalRequestSchema = z.object({
  assetIds: z.array(z.string().uuid()).min(1, 'Select at least one asset'),
  disposalReasonId: z.string().uuid({ message: 'Disposal reason is required' }),
  remarks: z.string().max(500).optional().nullable(),
});
export type DisposalRequestInput = z.infer<typeof disposalRequestSchema>;

export const approvalDecisionSchema = z.object({
  requestIds: z.array(z.string().uuid()).min(1),
  decision: z.enum(['APPROVE', 'REJECT']),
  comment: z.string().max(1000).optional().nullable(),
});
export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;

// ─────────────── maintenance repair-request workflow (Screen 7) ───────────────

export const maintenanceRequestCreateSchema = z.object({
  assetId: z.string().uuid({ message: 'Select an asset' }),
  title: z.string().min(1, 'Title is required').max(200),
  description: z.string().min(1, 'Describe the issue').max(2000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  photoKey: z.string().max(500).optional().nullable(),
});
export type MaintenanceRequestCreateInput = z.infer<typeof maintenanceRequestCreateSchema>;

export const maintenanceDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  note: z.string().max(1000).optional().nullable(),
});
export type MaintenanceDecisionInput = z.infer<typeof maintenanceDecisionSchema>;

export const maintenanceAssignSchema = z.object({
  technicianId: z.string().uuid({ message: 'Select a technician' }),
});
export type MaintenanceAssignInput = z.infer<typeof maintenanceAssignSchema>;

export const maintenanceResolveSchema = z.object({
  resolution: z.string().max(2000).optional().nullable(),
});
export type MaintenanceResolveInput = z.infer<typeof maintenanceResolveSchema>;

// ───────────────────────── audit cycles (Screen 8) ─────────────────────────

export const auditCycleCreateSchema = z.object({
  name: z.string().min(1, 'Cycle name is required').max(200),
  scopeType: z.enum(['DEPARTMENT', 'LOCATION', 'ALL']).default('ALL'),
  departmentId: z.string().uuid().optional().nullable(),
  locationId: z.string().uuid().optional().nullable(),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  auditorIds: z.array(z.string().uuid()).default([]),
  notes: z.string().max(1000).optional().nullable(),
});
export type AuditCycleCreateInput = z.infer<typeof auditCycleCreateSchema>;

export const auditItemMarkSchema = z.object({
  result: z.enum(['PENDING', 'VERIFIED', 'MISSING', 'DAMAGED']),
  notes: z.string().max(1000).optional().nullable(),
});
export type AuditItemMarkInput = z.infer<typeof auditItemMarkSchema>;

/**
 * Multi-level approval state machine (pure, unit-tested).
 * A request needs approvals at levels 1..requiredLevel in order.
 * An approver may decide a level iff their approveLevel >= the pending level.
 * REJECT at any level short-circuits the whole request.
 */
export interface ApprovalState {
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  requiredLevel: number;
  currentLevel: number; // next level awaiting decision (1-based)
}

export function canDecide(state: ApprovalState, approverLevel: number): boolean {
  return state.status === 'PENDING' && approverLevel >= state.currentLevel;
}

export function applyDecision(
  state: ApprovalState,
  decision: 'APPROVE' | 'REJECT',
): ApprovalState {
  if (state.status !== 'PENDING') return state;
  if (decision === 'REJECT') return { ...state, status: 'REJECTED' };
  const next = state.currentLevel + 1;
  if (next > state.requiredLevel) {
    return { ...state, status: 'APPROVED', currentLevel: state.requiredLevel };
  }
  return { ...state, currentLevel: next };
}
