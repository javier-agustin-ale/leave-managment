const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export interface PartialDayBoundaries {
  startAfternoon?: boolean;
  endMorning?: boolean;
}

export function formatWorkingDaysLabel(workingDays: number): string {
  const unit = workingDays === 0.5 || workingDays === 1 ? 'day' : 'days';
  return `${workingDays} working ${unit}`;
}

export function calculateWorkingDays(
  startDate: string,
  endDate: string,
  holidayDates: Set<string> = new Set(),
  partialDays: PartialDayBoundaries = {},
): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return 0;
  }

  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (
    Number.isNaN(start) ||
    Number.isNaN(end) ||
    new Date(start).toISOString().slice(0, 10) !== startDate ||
    new Date(end).toISOString().slice(0, 10) !== endDate ||
    end < start
  ) {
    return 0;
  }

  let workingDays = 0;
  for (let day = start; day <= end; day += MILLISECONDS_PER_DAY) {
    const weekday = new Date(day).getUTCDay();
    const date = new Date(day).toISOString().slice(0, 10);
    if (weekday !== 0 && weekday !== 6 && !holidayDates.has(date)) {
      const isPartialBoundary =
        (date === startDate && partialDays.startAfternoon) ||
        (date === endDate && partialDays.endMorning);
      workingDays += isPartialBoundary ? 0.5 : 1;
    }
  }

  return workingDays;
}
