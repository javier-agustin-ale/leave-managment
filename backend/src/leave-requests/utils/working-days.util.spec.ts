import { describe, expect, it } from 'vitest';
import {
  calculateDailyWorkingDays,
  calculateWorkingDays,
} from './working-days.util.js';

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

  it('excludes public holidays on weekdays', () => {
    expect(
      calculateWorkingDays(
        new Date('2026-03-09T00:00:00.000Z'),
        new Date('2026-03-11T00:00:00.000Z'),
        new Set(['2026-03-10']),
      ),
    ).toBe(2);
  });

  it('does not double-subtract public holidays on weekends', () => {
    expect(
      calculateWorkingDays(
        new Date('2026-03-06T00:00:00.000Z'),
        new Date('2026-03-09T00:00:00.000Z'),
        new Set(['2026-03-07', '2026-03-09']),
      ),
    ).toBe(1);
  });

  it('deducts half a day for each working-day boundary selected', () => {
    expect(
      calculateWorkingDays(
        new Date('2026-03-09T00:00:00.000Z'),
        new Date('2026-03-11T00:00:00.000Z'),
        new Set(),
        { startAfternoon: true, endMorning: true },
      ),
    ).toBe(2);
  });

  it('does not deduct a half day for a weekend or public-holiday boundary', () => {
    expect(
      calculateWorkingDays(
        new Date('2026-03-06T00:00:00.000Z'),
        new Date('2026-03-08T00:00:00.000Z'),
        new Set(),
        { startAfternoon: true, endMorning: true },
      ),
    ).toBe(0.5);
    expect(
      calculateWorkingDays(
        new Date('2026-03-09T00:00:00.000Z'),
        new Date('2026-03-09T00:00:00.000Z'),
        new Set(['2026-03-09']),
        { startAfternoon: true },
      ),
    ).toBe(0);
  });

  it('returns per-day fractional allocations consistent with the total', () => {
    const dailyUsages = calculateDailyWorkingDays(
      new Date('2026-03-06T00:00:00.000Z'),
      new Date('2026-03-10T00:00:00.000Z'),
      new Set(['2026-03-09']),
      { startAfternoon: true, endMorning: true },
    );

    expect(dailyUsages).toEqual([
      { date: '2026-03-06', workingDays: 0.5 },
      { date: '2026-03-10', workingDays: 0.5 },
    ]);
    expect(
      dailyUsages.reduce((total, usage) => total + usage.workingDays, 0),
    ).toBe(
      calculateWorkingDays(
        new Date('2026-03-06T00:00:00.000Z'),
        new Date('2026-03-10T00:00:00.000Z'),
        new Set(['2026-03-09']),
        { startAfternoon: true, endMorning: true },
      ),
    );
  });
});
