import { describe, expect, it } from 'vitest';
import { calculateWorkingDays, formatWorkingDaysLabel } from './working-days.util';

describe('calculateWorkingDays', () => {
  it('counts weekdays inclusively and excludes weekends', () => {
    expect(calculateWorkingDays('2026-12-14', '2026-12-18')).toBe(5);
    expect(calculateWorkingDays('2026-12-18', '2026-12-21')).toBe(2);
  });

  describe('formatWorkingDaysLabel', () => {
    it('uses singular wording for one day or a half day', () => {
      expect(formatWorkingDaysLabel(0.5)).toBe('0.5 working day');
      expect(formatWorkingDaysLabel(1)).toBe('1 working day');
    });

    it('uses plural wording for other fractional and whole-day amounts', () => {
      expect(formatWorkingDaysLabel(1.5)).toBe('1.5 working days');
      expect(formatWorkingDaysLabel(2)).toBe('2 working days');
    });
  });

  it('returns zero for invalid, reversed, or weekend-only dates', () => {
    expect(calculateWorkingDays('2026-02-30', '2026-03-02')).toBe(0);
    expect(calculateWorkingDays('2026-12-18', '2026-12-14')).toBe(0);
    expect(calculateWorkingDays('2026-12-19', '2026-12-20')).toBe(0);
  });

  it('excludes public holidays on weekdays but does not double-subtract weekends', () => {
    expect(calculateWorkingDays('2026-12-14', '2026-12-18', new Set(['2026-12-16']))).toBe(4);
    expect(
      calculateWorkingDays('2026-12-18', '2026-12-21', new Set(['2026-12-19', '2026-12-21'])),
    ).toBe(1);
  });

  it('deducts half a day for each selected working-day boundary', () => {
    expect(
      calculateWorkingDays('2026-12-14', '2026-12-16', new Set(), {
        startAfternoon: true,
        endMorning: true,
      }),
    ).toBe(2);
  });

  it('does not deduct a half day for a weekend or public-holiday boundary', () => {
    expect(
      calculateWorkingDays('2026-12-18', '2026-12-20', new Set(), {
        startAfternoon: true,
        endMorning: true,
      }),
    ).toBe(0.5);
    expect(
      calculateWorkingDays('2026-12-14', '2026-12-14', new Set(['2026-12-14']), {
        startAfternoon: true,
      }),
    ).toBe(0);
  });
});
