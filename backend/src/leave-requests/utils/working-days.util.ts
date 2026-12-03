export function calculateWorkingDays(startDate: Date, endDate: Date): number {
  const currentDate = new Date(startDate.getTime());
  const finalDate = new Date(endDate.getTime());
  currentDate.setUTCHours(0, 0, 0, 0);
  finalDate.setUTCHours(0, 0, 0, 0);

  let workingDays = 0;

  while (currentDate <= finalDate) {
    const dayOfWeek = currentDate.getUTCDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      workingDays += 1;
    }

    currentDate.setUTCDate(currentDate.getUTCDate() + 1);
  }

  return workingDays;
}
