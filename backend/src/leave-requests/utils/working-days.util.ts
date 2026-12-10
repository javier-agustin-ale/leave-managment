export interface PartialDayBoundaries {
  startAfternoon?: boolean;
  endMorning?: boolean;
}

export function calculateWorkingDays(
  startDate: Date,
  endDate: Date,
  holidayDates: Set<string> = new Set(),
  partialDays: PartialDayBoundaries = {},
): number {
  const currentDate = new Date(startDate.getTime());
  const finalDate = new Date(endDate.getTime());
  currentDate.setUTCHours(0, 0, 0, 0);
  finalDate.setUTCHours(0, 0, 0, 0);
  const startDateKey = currentDate.toISOString().slice(0, 10);
  const endDateKey = finalDate.toISOString().slice(0, 10);

  let workingDays = 0;

  while (currentDate <= finalDate) {
    const dayOfWeek = currentDate.getUTCDay();
    const date = currentDate.toISOString().slice(0, 10);
    if (
      dayOfWeek !== 0 &&
      dayOfWeek !== 6 &&
      !holidayDates.has(date)
    ) {
      const isPartialBoundary =
        (date === startDateKey && partialDays.startAfternoon) ||
        (date === endDateKey && partialDays.endMorning);
      workingDays += isPartialBoundary ? 0.5 : 1;
    }

    currentDate.setUTCDate(currentDate.getUTCDate() + 1);
  }

  return workingDays;
}
