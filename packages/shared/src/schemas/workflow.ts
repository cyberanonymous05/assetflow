import { z } from 'zod';

export const movementRequestSchema = z.object({
  assetIds: z.array(z.string().uuid()).min(1, 'Select at least one asset'),
  toLocationId: z.string().uuid({ message: 'Destination room is required' }),
  toDepartmentId: z.string().uuid().optional().nullable(),
  toCustodianId: z.string().uuid().optional().nullable(),
  reason: z.string().min(1, 'Movement reason is required').max(500),
});
export type MovementRequestInput = z.infer<typeof movementRequestSchema>;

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
