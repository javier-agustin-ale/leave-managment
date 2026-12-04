import { describe, expect, it } from 'vitest';
import { calculateWorkingDays } from './working-days.util';

describe('calculateWorkingDays', () => {
  it('counts weekdays inclusively and excludes weekends', () => {
    expect(calculateWorkingDays('2026-12-14', '2026-12-18')).toBe(5);
    expect(calculateWorkingDays('2026-12-18', '2026-12-21')).toBe(2);
  });

  it('returns zero for invalid, reversed, or weekend-only dates', () => {
    expect(calculateWorkingDays('2026-02-30', '2026-03-02')).toBe(0);
    expect(calculateWorkingDays('2026-12-18', '2026-12-14')).toBe(0);
    expect(calculateWorkingDays('2026-12-19', '2026-12-20')).toBe(0);
  });
});
