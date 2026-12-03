import { describe, expect, it } from 'vitest';
import { calculateWorkingDays } from './working-days.util.js';

describe('calculateWorkingDays', () => {
  it('counts weekdays inclusively across a weekend', () => {
    expect(
      calculateWorkingDays(
        new Date('2026-03-06T12:00:00.000Z'),
        new Date('2026-03-10T08:00:00.000Z'),
      ),
    ).toBe(3);
  });

  it('counts weekdays across multiple weekends', () => {
    expect(
      calculateWorkingDays(
        new Date('2026-03-06T12:00:00.000Z'),
        new Date('2026-03-16T08:00:00.000Z'),
      ),
    ).toBe(7);
  });

  it('returns one for a single weekday and zero for a weekend', () => {
    expect(
      calculateWorkingDays(
        new Date('2026-03-09T00:00:00.000Z'),
        new Date('2026-03-09T23:59:59.999Z'),
      ),
    ).toBe(1);
    expect(
      calculateWorkingDays(
        new Date('2026-03-07T00:00:00.000Z'),
        new Date('2026-03-08T23:59:59.999Z'),
      ),
    ).toBe(0);
  });

  it('returns zero when the end date is before the start date', () => {
    expect(
      calculateWorkingDays(
        new Date('2026-03-10T00:00:00.000Z'),
        new Date('2026-03-09T00:00:00.000Z'),
      ),
    ).toBe(0);
  });
});
