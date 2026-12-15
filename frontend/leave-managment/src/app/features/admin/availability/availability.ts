import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { finalize } from 'rxjs';
import {
  AvailabilityStatus,
  LeaveType,
  TeamLeaderSummary,
  User,
  UserAvailability,
} from '../../../core/models/models';
import { HolidaysService, PublicHoliday } from '../../../core/services/holidays.service';
import { LeaveRequestsService } from '../../../core/services/leave-requests.service';
import { CompanyAvailabilityParams, UsersService } from '../../../core/services/users.service';
import {
  calculateWorkingDays,
  formatWorkingDaysLabel,
} from '../../../shared/utils/working-days.util';

type StatusFilter = AvailabilityStatus | 'ALL';

interface CalendarDay {
  date: string;
  dayNumber: string;
  weekday: string;
  isoWeek: number;
  isWeekend: boolean;
  isToday: boolean;
  holiday: PublicHoliday | null;
  isPublicHoliday: boolean;
}

interface CalendarWeek {
  number: number;
  days: CalendarDay[];
}

interface CalendarLeave {
  id: string;
  type: LeaveType;
  startIndex: number;
  span: number;
  lane: number;
  startAfternoon: boolean;
  endMorning: boolean;
  workingDays: number;
  dateRange: string;
}

interface CalendarEmployee extends UserAvailability {
  calendarLeaves: CalendarLeave[];
  leaveLaneCount: number;
}

function currentMonthValue(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function parseMonth(month: string): { year: number; monthIndex: number } {
  const [year, monthNumber] = month.split('-').map(Number);
  return { year, monthIndex: monthNumber - 1 };
}

function toDateValue(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function dateOnlyValue(dateValue: string): string {
  return dateValue.slice(0, 10);
}

function weekStartDate(dateValue: string): string {
  const [year, month, day] = dateValue.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return toDateValue(date.getFullYear(), date.getMonth(), date.getDate());
}

function isoWeekNumber(year: number, monthIndex: number, day: number): number {
  const date = new Date(Date.UTC(year, monthIndex, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function dateTimestamp(dateValue: string): number {
  const [year, month, day] = dateOnlyValue(dateValue).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function formatLeaveDateRange(startDate: string, endDate: string): string {
  const [startYear, startMonth, startDay] = dateOnlyValue(startDate).split('-').map(Number);
  const [endYear, endMonth, endDay] = dateOnlyValue(endDate).split('-').map(Number);
  const start = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  const end = new Date(Date.UTC(endYear, endMonth - 1, endDay));
  const startLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(startYear !== endYear ? { year: 'numeric' as const } : {}),
    timeZone: 'UTC',
  }).format(start);
  const endLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(end);
  return `${startLabel} – ${endLabel}`;
}

@Component({
  selector: 'app-admin-availability',
  templateUrl: './availability.html',
})
export class AdminAvailability {
  private readonly usersService = inject(UsersService);
  private readonly holidaysService = inject(HolidaysService);
  private readonly leaveRequestsService = inject(LeaveRequestsService);
  private readonly injector = inject(Injector);
  private readonly refreshToken = signal(0);
  private readonly todayRefreshToken = signal(0);
  private readonly todayHolidayRefreshToken = signal(0);
  private readonly holidayRefreshToken = signal(0);
  private readonly shouldScrollToCurrentWeek = signal(true);
  private readonly calendarViewport = viewChild<ElementRef<HTMLDivElement>>('calendarViewport');

  protected readonly selectedMonth = signal(currentMonthValue());
  protected readonly searchTerm = signal('');
  protected readonly statusFilter = signal<StatusFilter>('ALL');
  protected readonly teamLeaderFilter = signal('');
  protected readonly availability = signal<UserAvailability[] | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly teamLeaders = signal<TeamLeaderSummary[]>([]);
  protected readonly isTeamLeadersLoading = signal(true);
  protected readonly teamLeadersError = signal<string | null>(null);
  protected readonly publicHolidays = signal<PublicHoliday[]>([]);
  protected readonly isHolidayLoading = signal(true);
  protected readonly holidayError = signal<string | null>(null);
  protected readonly todayAvailability = signal<UserAvailability[] | null>(null);
  protected readonly todayLoadError = signal<string | null>(null);
  protected readonly todayPublicHolidays = signal<PublicHoliday[] | null>(null);
  protected readonly todayHolidayError = signal<string | null>(null);
  protected readonly pendingRequestsCount = signal<number | null>(null);
  protected readonly isPendingRequestsLoading = signal(true);
  protected readonly pendingRequestsError = signal<string | null>(null);
  protected readonly formatWorkingDaysLabel = formatWorkingDaysLabel;

  protected readonly selectedYear = computed(() => parseMonth(this.selectedMonth()).year);
  protected readonly todayDate = computed(() => {
    const now = new Date();
    return toDateValue(now.getFullYear(), now.getMonth(), now.getDate());
  });
  protected readonly todayLabel = computed(() =>
    new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(`${this.todayDate()}T12:00:00`)),
  );
  protected readonly holidayByDate = computed(
    () => new Map(this.publicHolidays().map((holiday) => [holiday.date, holiday])),
  );
  protected readonly monthLabel = computed(() => {
    const { year, monthIndex } = parseMonth(this.selectedMonth());
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
      new Date(year, monthIndex, 1),
    );
  });
  protected readonly monthRange = computed(() => {
    const { year, monthIndex } = parseMonth(this.selectedMonth());
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return {
      startDate: toDateValue(year, monthIndex, 1),
      endDate: toDateValue(year, monthIndex, lastDay),
    };
  });
  protected readonly calendarDays = computed<CalendarDay[]>(() => {
    const { year, monthIndex } = parseMonth(this.selectedMonth());
    const today = new Date();
    const todayValue = toDateValue(today.getFullYear(), today.getMonth(), today.getDate());
    const dayCount = new Date(year, monthIndex + 1, 0).getDate();

    return Array.from({ length: dayCount }, (_, index) => {
      const day = index + 1;
      const date = new Date(year, monthIndex, day);
      const dateValue = toDateValue(year, monthIndex, day);
      const holiday = this.holidayByDate().get(dateValue) ?? null;
      return {
        date: dateValue,
        dayNumber: String(day).padStart(2, '0'),
        weekday: new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date),
        isoWeek: isoWeekNumber(year, monthIndex, day),
        isWeekend: date.getDay() === 0 || date.getDay() === 6,
        isToday: toDateValue(year, monthIndex, day) === todayValue,
        holiday,
        isPublicHoliday: holiday !== null,
      };
    });
  });
  protected readonly calendarWeeks = computed<CalendarWeek[]>(() => {
    const weeks: CalendarWeek[] = [];
    for (const day of this.calendarDays()) {
      const currentWeek = weeks.at(-1);
      if (currentWeek?.number === day.isoWeek) {
        currentWeek.days.push(day);
      } else {
        weeks.push({ number: day.isoWeek, days: [day] });
      }
    }
    return weeks;
  });
  protected readonly availabilityParams = computed<CompanyAvailabilityParams>(() => {
    const status = this.statusFilter();
    const teamLeaderId = this.teamLeaderFilter();
    const { startDate, endDate } = this.monthRange();
    return {
      startDate,
      endDate,
      ...(status === 'ALL' ? {} : { status }),
      ...(teamLeaderId ? { teamLeaderId } : {}),
    };
  });
  protected readonly todayAvailabilityParams = computed<CompanyAvailabilityParams>(() => {
    const date = this.todayDate();
    return {
      startDate: date,
      endDate: date,
    };
  });
  protected readonly filteredAvailability = computed<CalendarEmployee[]>(() => {
    const searchTerm = this.searchTerm().trim().toLocaleLowerCase();
    const days = this.calendarDays();
    const monthStart = days[0]?.date;
    const monthEnd = days.at(-1)?.date;
    if (!monthStart || !monthEnd) {
      return [];
    }

    return (this.availability() ?? [])
      .filter((person) => person.fullName.toLocaleLowerCase().includes(searchTerm))
      .map((person) => {
        const sortedLeaves = person.leaveRequests
          .filter(
            (leave) =>
              leave.status === 'APPROVED' &&
              dateTimestamp(leave.startDate) <= dateTimestamp(monthEnd) &&
              dateTimestamp(leave.endDate) >= dateTimestamp(monthStart),
          )
          .map((leave) => {
            const leaveStart = dateOnlyValue(leave.startDate);
            const leaveEnd = dateOnlyValue(leave.endDate);
            const clippedStart =
              dateTimestamp(leaveStart) < dateTimestamp(monthStart) ? monthStart : leaveStart;
            const clippedEnd =
              dateTimestamp(leaveEnd) > dateTimestamp(monthEnd) ? monthEnd : leaveEnd;
            return {
              leave,
              startAfternoon: leave.startAfternoon && leaveStart === clippedStart,
              endMorning: leave.endMorning && leaveEnd === clippedEnd,
              startIndex: Number(clippedStart.slice(-2)) - 1,
              endIndex: Number(clippedEnd.slice(-2)) - 1,
            };
          })
          .sort(
            (left, right) => left.startIndex - right.startIndex || left.endIndex - right.endIndex,
          );
        const laneEndIndexes: number[] = [];
        const calendarLeaves = sortedLeaves.map(
          ({ leave, startIndex, endIndex, startAfternoon, endMorning }) => {
            let lane = laneEndIndexes.findIndex((endIndexInLane) => endIndexInLane < startIndex);
            if (lane === -1) {
              lane = laneEndIndexes.length;
            }
            laneEndIndexes[lane] = endIndex;
            return {
              id: leave.id,
              type: leave.type,
              startIndex,
              span: endIndex - startIndex + 1,
              lane,
              startAfternoon,
              endMorning,
              workingDays: leave.workingDays,
              dateRange: formatLeaveDateRange(leave.startDate, leave.endDate),
            };
          },
        );

        return {
          ...person,
          calendarLeaves,
          leaveLaneCount: Math.max(1, laneEndIndexes.length),
        };
      });
  });
  protected readonly presentCount = computed(
    () =>
      this.filteredAvailability().filter((person) => person.presenceStatus === 'PRESENT').length,
  );
  protected readonly absentCount = computed(
    () => this.filteredAvailability().filter((person) => person.presenceStatus === 'ABSENT').length,
  );
  protected readonly activeEmployeesToday = computed(() =>
    (this.todayAvailability() ?? []).filter(
      (person) => person.isActive && person.role !== 'ADMINISTRATOR',
    ),
  );
  protected readonly isTodayWorkingDay = computed(() => {
    const holidays = this.todayPublicHolidays();
    return (
      holidays !== null &&
      calculateWorkingDays(
        this.todayDate(),
        this.todayDate(),
        new Set(holidays.map((holiday) => holiday.date)),
      ) > 0
    );
  });
  protected readonly isTodayOverviewReady = computed(
    () => this.todayAvailability() !== null && this.todayPublicHolidays() !== null,
  );
  protected readonly presentTodayCount = computed(
    () => this.activeEmployeesToday().length - this.absentTodayCount(),
  );
  protected readonly absentTodayCount = computed(() =>
    this.isTodayWorkingDay()
      ? this.activeEmployeesToday().filter((person) => person.presenceStatus === 'ABSENT').length
      : 0,
  );
  protected readonly todayAvailabilityPercentage = computed(() => {
    const total = this.activeEmployeesToday().length;
    return total === 0 ? 0 : Math.round((this.presentTodayCount() / total) * 100);
  });

  private readonly availabilityEffect = effect((onCleanup) => {
    const params = this.availabilityParams();
    this.shouldScrollToCurrentWeek.set(this.selectedMonth() === currentMonthValue());
    this.refreshToken();
    this.isLoading.set(true);
    this.loadError.set(null);
    this.availability.set(null);

    const subscription = this.usersService
      .getCompanyAvailability(params)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (availability) => this.availability.set(availability),
        error: (error: unknown) => {
          this.loadError.set(this.getErrorMessage(error));
        },
      });

    onCleanup(() => subscription.unsubscribe());
  });

  private readonly scrollToCurrentWeekEffect = effect(() => {
    if (
      !this.shouldScrollToCurrentWeek() ||
      this.selectedMonth() !== currentMonthValue() ||
      this.isLoading() ||
      this.availability() === null ||
      this.filteredAvailability().length === 0
    ) {
      return;
    }

    afterNextRender(
      () => {
        if (
          !this.shouldScrollToCurrentWeek() ||
          this.selectedMonth() !== currentMonthValue() ||
          this.isLoading() ||
          this.availability() === null ||
          this.filteredAvailability().length === 0
        ) {
          return;
        }

        if (this.scrollCalendarToCurrentWeek()) {
          this.shouldScrollToCurrentWeek.set(false);
        }
      },
      { injector: this.injector },
    );
  });

  private readonly todayAvailabilityEffect = effect((onCleanup) => {
    const params = this.todayAvailabilityParams();
    this.todayRefreshToken();
    this.todayLoadError.set(null);
    this.todayAvailability.set(null);

    const subscription = this.usersService.getCompanyAvailability(params).subscribe({
      next: (availability) => this.todayAvailability.set(availability),
      error: (error: unknown) => {
        this.todayLoadError.set(this.getErrorMessage(error));
      },
    });

    onCleanup(() => subscription.unsubscribe());
  });

  private readonly holidaysEffect = effect((onCleanup) => {
    const year = this.selectedYear();
    this.holidayRefreshToken();
    this.isHolidayLoading.set(true);
    this.holidayError.set(null);
    this.publicHolidays.set([]);

    const subscription = this.holidaysService
      .getPublicHolidays(year)
      .pipe(finalize(() => this.isHolidayLoading.set(false)))
      .subscribe({
        next: (holidays) => this.publicHolidays.set(holidays),
        error: (error: unknown) => {
          this.holidayError.set(this.getErrorMessage(error));
        },
      });

    onCleanup(() => subscription.unsubscribe());
  });

  private readonly todayHolidaysEffect = effect((onCleanup) => {
    const todayYear = Number(this.todayDate().slice(0, 4));
    const selectedYear = this.selectedYear();

    if (selectedYear === todayYear) {
      const isLoading = this.isHolidayLoading();
      const error = this.holidayError();
      this.todayPublicHolidays.set(isLoading || error ? null : this.publicHolidays());
      this.todayHolidayError.set(isLoading ? null : error);
      return;
    }

    this.todayHolidayRefreshToken();
    this.todayPublicHolidays.set(null);
    this.todayHolidayError.set(null);
    const subscription = this.holidaysService.getPublicHolidays(todayYear).subscribe({
      next: (holidays) => this.todayPublicHolidays.set(holidays),
      error: (error: unknown) => {
        this.todayHolidayError.set(this.getErrorMessage(error));
      },
    });

    onCleanup(() => subscription.unsubscribe());
  });

  constructor() {
    this.loadTeamLeaders();
    this.loadPendingRequestsCount();
  }

  protected changeMonth(offset: number): void {
    const { year, monthIndex } = parseMonth(this.selectedMonth());
    const nextMonth = new Date(year, monthIndex + offset, 1);
    this.selectedMonth.set(
      `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}`,
    );
  }

  protected goToCurrentMonth(): void {
    this.shouldScrollToCurrentWeek.set(true);
    this.selectedMonth.set(currentMonthValue());
  }

  protected setSearchTerm(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) {
      this.searchTerm.set(input.value);
    }
  }

  protected setStatusFilter(status: StatusFilter): void {
    this.statusFilter.set(status);
  }

  protected setTeamLeaderFilter(event: Event): void {
    const select = event.target;
    if (select instanceof HTMLSelectElement) {
      this.teamLeaderFilter.set(select.value);
    }
  }

  protected resetFilters(): void {
    this.goToCurrentMonth();
    this.searchTerm.set('');
    this.statusFilter.set('ALL');
    this.teamLeaderFilter.set('');
  }

  protected refreshAvailability(): void {
    this.refreshToken.update((token) => token + 1);
  }

  protected refreshTodayAvailability(): void {
    this.todayRefreshToken.update((token) => token + 1);
  }

  protected refreshTodayHolidays(): void {
    if (this.selectedYear() === Number(this.todayDate().slice(0, 4))) {
      this.refreshPublicHolidays();
      return;
    }
    this.todayHolidayRefreshToken.update((token) => token + 1);
  }

  protected refreshPendingRequestsCount(): void {
    this.loadPendingRequestsCount();
  }

  protected refreshTeamLeaders(): void {
    this.loadTeamLeaders();
  }

  protected refreshPublicHolidays(): void {
    this.holidayRefreshToken.update((token) => token + 1);
  }

  protected roleLabel(role: User['role']): string {
    switch (role) {
      case 'ADMINISTRATOR':
        return 'Administrator';
      case 'TEAM_LEADER':
        return 'Team Leader';
      case 'EMPLOYEE':
        return 'Employee';
    }
  }

  protected leaveTypeLabel(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'Vacation';
      case 'PERSONAL':
        return 'Personal leave';
      case 'SICK':
        return 'Sick leave';
      case 'CHILD_SICK':
        return 'Child Sick';
      case 'EDUCATIONAL_LEAVE':
        return 'Educational Leave';
      case 'FAMILY_CARE':
        return 'Family Care';
    }
  }

  protected leaveTypeClass(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'border-emerald-300 bg-emerald-200/90';
      case 'SICK':
        return 'border-rose-300 bg-rose-200/90';
      case 'PERSONAL':
        return 'border-sky-300 bg-sky-200/90';
      case 'CHILD_SICK':
        return 'border-orange-300 bg-orange-200/90';
      case 'EDUCATIONAL_LEAVE':
        return 'border-amber-300 bg-amber-200/90';
      case 'FAMILY_CARE':
        return 'border-violet-300 bg-violet-200/90';
    }
  }

  protected leaveTypeTextClass(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'text-emerald-900';
      case 'SICK':
        return 'text-rose-900';
      case 'PERSONAL':
        return 'text-sky-900';
      case 'CHILD_SICK':
        return 'text-orange-900';
      case 'EDUCATIONAL_LEAVE':
        return 'text-amber-900';
      case 'FAMILY_CARE':
        return 'text-violet-900';
    }
  }

  protected leaveMaskImage(leave: CalendarLeave): string | null {
    if (
      (!leave.startAfternoon && !leave.endMorning) ||
      (leave.span === 1 && leave.startAfternoon && leave.endMorning)
    ) {
      return null;
    }

    const stops = leave.startAfternoon
      ? [
          'transparent 0%',
          `transparent ${(50 / leave.span).toFixed(4)}%`,
          `white ${(50 / leave.span).toFixed(4)}%`,
        ]
      : ['white 0%'];
    if (leave.endMorning) {
      const endHalfStart = (((leave.span - 0.5) / leave.span) * 100).toFixed(4);
      stops.push(`white ${endHalfStart}%`, `transparent ${endHalfStart}%`, 'transparent 100%');
    } else {
      stops.push('white 100%');
    }
    return `linear-gradient(to right, ${stops.join(', ')})`;
  }

  protected calendarGridColumns(): string {
    return `minmax(14rem, 15rem) repeat(${this.calendarDays().length}, minmax(2.75rem, 1fr))`;
  }

  private scrollCalendarToCurrentWeek(): boolean {
    const viewport = this.calendarViewport()?.nativeElement;
    const days = this.calendarDays();
    const targetDate =
      days.find((day) => day.date === weekStartDate(this.todayDate()))?.date ?? days[0]?.date;
    if (!viewport || !targetDate) {
      return false;
    }

    const employeeHeader = viewport.querySelector<HTMLElement>('[role="columnheader"]');
    const targetHeader = viewport.querySelector<HTMLElement>(
      `[data-calendar-date="${targetDate}"]`,
    );
    if (!employeeHeader || !targetHeader) {
      return false;
    }

    const viewportLeft = viewport.getBoundingClientRect().left + viewport.clientLeft;
    const desiredScrollLeft =
      viewport.scrollLeft +
      targetHeader.getBoundingClientRect().left -
      viewportLeft -
      employeeHeader.getBoundingClientRect().width;
    viewport.scrollLeft = Math.max(0, desiredScrollLeft);
    return true;
  }

  protected userInitials(fullName: string): string {
    return (
      fullName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0))
        .join('')
        .toUpperCase() || 'U'
    );
  }

  protected dayCellClass(day: CalendarDay): string {
    if (day.isPublicHoliday && day.isToday) {
      return 'border-x border-amber-300 bg-amber-100/80 ring-1 ring-inset ring-indigo-200';
    }
    if (day.isPublicHoliday) {
      return 'border-x border-amber-200 bg-amber-100/80';
    }
    if (day.isToday) {
      return 'border-x border-indigo-200 bg-indigo-100/80';
    }
    if (day.isWeekend) {
      return 'bg-slate-200/80';
    }
    return 'bg-white';
  }

  protected dayHeaderClass(day: CalendarDay): string {
    const base = 'border-b border-r px-1 py-2 text-center';
    if (day.isPublicHoliday) {
      return `${base} border-amber-300 bg-amber-100 text-amber-950 ${
        day.isToday ? 'ring-2 ring-inset ring-indigo-300' : ''
      }`;
    }
    if (day.isToday) {
      return `${base} border-slate-600 bg-indigo-600 text-white ring-2 ring-inset ring-indigo-300`;
    }
    return `${base} border-slate-600 bg-slate-700 text-white`;
  }

  private loadTeamLeaders(): void {
    this.isTeamLeadersLoading.set(true);
    this.teamLeadersError.set(null);
    this.usersService
      .getUsers()
      .pipe(finalize(() => this.isTeamLeadersLoading.set(false)))
      .subscribe({
        next: (users) => {
          this.teamLeaders.set(
            users
              .filter((user) => user.role === 'TEAM_LEADER' && user.isActive !== false)
              .map(({ id, fullName }) => ({ id, fullName })),
          );
        },
        error: (error: unknown) => {
          this.teamLeadersError.set(this.getErrorMessage(error));
        },
      });
  }

  private loadPendingRequestsCount(): void {
    this.isPendingRequestsLoading.set(true);
    this.pendingRequestsCount.set(null);
    this.pendingRequestsError.set(null);
    this.leaveRequestsService
      .getPendingRequestCount()
      .pipe(finalize(() => this.isPendingRequestsLoading.set(false)))
      .subscribe({
        next: (count) => this.pendingRequestsCount.set(count),
        error: (error: unknown) => {
          this.pendingRequestsError.set(this.getErrorMessage(error));
        },
      });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const responseMessage =
        typeof error.error === 'object' && error.error !== null ? error.error['message'] : null;
      if (typeof responseMessage === 'string') {
        return responseMessage;
      }
      if (
        Array.isArray(responseMessage) &&
        responseMessage.every((message: unknown) => typeof message === 'string')
      ) {
        return responseMessage.join(' ');
      }
      if (error.status === 0) {
        return 'We couldn’t reach the server. Check your connection and try again.';
      }
    }

    return 'Something went wrong. Please try again.';
  }
}
