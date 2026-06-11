import { describe, expect, it } from 'vitest';
import { applyDecision, canDecide, type ApprovalState } from './workflow';

const pending = (requiredLevel: number, currentLevel = 1): ApprovalState => ({
  status: 'PENDING',
  requiredLevel,
  currentLevel,
});

describe('approval state machine', () => {
  it('approves a single-level request in one step', () => {
    expect(applyDecision(pending(1), 'APPROVE')).toEqual({
      status: 'APPROVED',
      requiredLevel: 1,
      currentLevel: 1,
    });
  });

  it('advances through levels until requiredLevel is met', () => {
    let s = pending(3);
    s = applyDecision(s, 'APPROVE');
    expect(s).toMatchObject({ status: 'PENDING', currentLevel: 2 });
    s = applyDecision(s, 'APPROVE');
    expect(s).toMatchObject({ status: 'PENDING', currentLevel: 3 });
    s = applyDecision(s, 'APPROVE');
    expect(s.status).toBe('APPROVED');
  });

  it('reject short-circuits at any level', () => {
    const s = applyDecision(pending(3, 2), 'REJECT');
    expect(s.status).toBe('REJECTED');
  });

  it('ignores decisions on settled requests', () => {
    const settled: ApprovalState = { status: 'APPROVED', requiredLevel: 1, currentLevel: 1 };
    expect(applyDecision(settled, 'REJECT')).toEqual(settled);
  });

  it('canDecide requires approver level >= pending level', () => {
    expect(canDecide(pending(3, 2), 1)).toBe(false);
    expect(canDecide(pending(3, 2), 2)).toBe(true);
    expect(canDecide(pending(3, 2), 9)).toBe(true);
    expect(canDecide({ ...pending(1), status: 'REJECTED' }, 9)).toBe(false);
  });
});
