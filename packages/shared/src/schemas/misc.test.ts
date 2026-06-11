import { describe, expect, it } from 'vitest';
import { currentBookValue, decliningBalanceSchedule, straightLineSchedule } from './misc';

describe('straightLineSchedule', () => {
  it('depreciates evenly to zero', () => {
    const rows = straightLineSchedule(1000, 4);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toEqual({ year: 1, openingValue: 1000, depreciation: 250, closingValue: 750 });
    expect(rows[3].closingValue).toBe(0);
  });

  it('returns empty for invalid inputs', () => {
    expect(straightLineSchedule(0, 5)).toEqual([]);
    expect(straightLineSchedule(100, 0)).toEqual([]);
  });
});

describe('decliningBalanceSchedule', () => {
  it('applies the rate to the opening balance each year', () => {
    const rows = decliningBalanceSchedule(1000, 0.5);
    expect(rows[0].depreciation).toBe(500);
    expect(rows[1].openingValue).toBe(500);
    expect(rows[1].depreciation).toBe(250);
  });
});

describe('currentBookValue', () => {
  it('returns full price before capitalisation', () => {
    const future = new Date(Date.now() + 86400000);
    expect(currentBookValue(1000, 5, future)).toBe(1000);
  });

  it('halves after half the life', () => {
    const asOf = new Date('2025-01-01');
    const cap = new Date('2022-07-02'); // ~2.5 years before
    const v = currentBookValue(1000, 5, cap, asOf);
    expect(v).toBeGreaterThan(480);
    expect(v).toBeLessThan(520);
  });

  it('floors at zero after the life ends', () => {
    const cap = new Date('2000-01-01');
    expect(currentBookValue(1000, 5, cap, new Date('2020-01-01'))).toBe(0);
  });
});
