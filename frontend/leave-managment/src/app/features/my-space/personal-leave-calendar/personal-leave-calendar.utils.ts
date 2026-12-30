import { LeaveRequest } from '../../../core/models/models';
import { PublicHoliday } from '../../../core/services/holidays.service';

export interface PersonalCalendarDate {
  date: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  holiday: PublicHoliday | null;
}

export interface PersonalCalendarEvent {
  request: LeaveRequest;
  startColumn: number;
  endColumn: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

export interface PersonalCalendarWeek {
  dates: PersonalCalendarDate[];
  events: PersonalCalendarEvent[];
  laneCount: number;
}

function dateToIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDate(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return dateToIso(parsed) === date ? parsed : null;
}

function daysBetween(startDate: string, endDate: string): number {
  return (
    (Date.parse(`${endDate}T00:00:00.000Z`) - Date.parse(`${startDate}T00:00:00.000Z`)) / 86_400_000
  );
}

export function buildPersonalCalendarWeeks(
  year: number,
  month: number,
  requests: LeaveRequest[],
  today = dateToIso(new Date()),
  holidays: PublicHoliday[] = [],
): PersonalCalendarWeek[] {
  const monthStart = new Date(Date.UTC(year, month, 1));
  const monthEnd = new Date(Date.UTC(year, month + 1, 0));
  const firstWeekday = (monthStart.getUTCDay() + 6) % 7;
  const gridStart = new Date(monthStart);
  gridStart.setUTCDate(gridStart.getUTCDate() - firstWeekday);
  const weekCount = Math.ceil((firstWeekday + monthEnd.getUTCDate()) / 7);
  const uniqueRequests = new Map<string, LeaveRequest>();
  const holidaysByDate = new Map(holidays.map((holiday) => [holiday.date, holiday]));

  for (const request of requests) {
    if (request.status !== 'APPROVED' && request.status !== 'PENDING') {
      continue;
    }
    const startDate = request.startDate.slice(0, 10);
    const endDate = request.endDate.slice(0, 10);
    if (!parseDate(startDate) || !parseDate(endDate) || endDate < startDate) {
      continue;
    }
    uniqueRequests.set(request.id, request);
  }

  const validRequests = [...uniqueRequests.values()].sort((left, right) => {
    const startComparison = left.startDate.localeCompare(right.startDate);
    return (
      startComparison ||
      left.endDate.localeCompare(right.endDate) ||
      left.id.localeCompare(right.id)
    );
  });

  return Array.from({ length: weekCount }, (_, weekIndex) => {
    const weekStart = new Date(gridStart);
    weekStart.setUTCDate(weekStart.getUTCDate() + weekIndex * 7);
    const weekStartIso = dateToIso(weekStart);
    const weekEnd = new Date(weekStart);
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
    const weekEndIso = dateToIso(weekEnd);
    const dates = Array.from({ length: 7 }, (_, dayIndex) => {
      const date = new Date(weekStart);
      date.setUTCDate(date.getUTCDate() + dayIndex);
      const isoDate = dateToIso(date);
      const weekday = date.getUTCDay();
      return {
        date: isoDate,
        dayNumber: date.getUTCDate(),
        isCurrentMonth: date.getUTCMonth() === month,
        isToday: isoDate === today,
        isWeekend: weekday === 0 || weekday === 6,
        holiday: holidaysByDate.get(isoDate) ?? null,
      };
    });

    const laneEnds: string[] = [];
    const events: PersonalCalendarEvent[] = [];
    for (const request of validRequests) {
      const requestStart = request.startDate.slice(0, 10);
      const requestEnd = request.endDate.slice(0, 10);
      if (requestEnd < weekStartIso || requestStart > weekEndIso) {
        continue;
      }

      const visibleStart = requestStart < weekStartIso ? weekStartIso : requestStart;
      const visibleEnd = requestEnd > weekEndIso ? weekEndIso : requestEnd;
      const startColumn = daysBetween(weekStartIso, visibleStart);
      const endColumn = daysBetween(weekStartIso, visibleEnd);
      let lane = laneEnds.findIndex((laneEnd) => laneEnd < visibleStart);
      if (lane === -1) {
        lane = laneEnds.length;
      }
      laneEnds[lane] = visibleEnd;
      events.push({
        request,
        startColumn,
        endColumn,
        lane,
        continuesBefore: requestStart < weekStartIso,
        continuesAfter: requestEnd > weekEndIso,
      });
    }

    return { dates, events, laneCount: laneEnds.length };
  });
}
