import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { FormField, disabled, form, required } from '@angular/forms/signals';
import { finalize } from 'rxjs';
import {
  CreateLeaveRequestPayload,
  LeaveRequestsService,
} from '../../core/services/leave-requests.service';
import { HolidaysService, PublicHoliday } from '../../core/services/holidays.service';
import {
  LeaveRequest,
  LeaveStatus,
  TeamLeaderSummary,
  EntitlementLeaveType,
  LeaveType,
  LeaveEntitlementBalance,
  LeaveBalances,
  RequestableLeaveType,
} from '../../core/models/models';
import { calculateWorkingDays, formatWorkingDaysLabel } from '../../shared/utils/working-days.util';
import { PersonalLeaveCalendar } from './personal-leave-calendar/personal-leave-calendar';

interface LeaveRequestDraft {
  type: RequestableLeaveType;
  startDate: string;
  endDate: string;
  startAfternoon: boolean;
  endMorning: boolean;
  reason: string;
  backupTeamLeaderId: string;
}

interface CalendarCell {
  date: string;
  dayNumber: number;
  isWeekend: boolean;
  leaveMarker: ExistingLeaveMarker | null;
}

type ExistingLeaveStatus = Extract<LeaveStatus, 'APPROVED' | 'PENDING'>;
type LeaveDayPart = 'FULL_DAY' | 'MORNING' | 'AFTERNOON';

interface ExistingLeaveMarker {
  requestId: string;
  status: ExistingLeaveStatus;
  part: LeaveDayPart;
}

interface LeaveBoundaryFlags {
  startAfternoon: boolean;
  endMorning: boolean;
}

type SingleDayPart = 'FULL_DAY' | 'MORNING' | 'AFTERNOON';

function requestPartOnDate(request: LeaveRequest, date: string): LeaveDayPart {
  const startDate = request.startDate.slice(0, 10);
  const endDate = request.endDate.slice(0, 10);
  if (startDate === endDate && date === startDate) {
    return request.startAfternoon ? 'AFTERNOON' : request.endMorning ? 'MORNING' : 'FULL_DAY';
  }
  if (date === startDate && request.startAfternoon) {
    return 'AFTERNOON';
  }
  if (date === endDate && request.endMorning) {
    return 'MORNING';
  }
  return 'FULL_DAY';
}

const EMPTY_DRAFT: LeaveRequestDraft = {
  type: 'VACATION',
  startDate: '',
  endDate: '',
  startAfternoon: false,
  endMorning: false,
  reason: '',
  backupTeamLeaderId: '',
};

@Component({
  selector: 'app-my-space',
  imports: [DatePipe, FormField, PersonalLeaveCalendar],
  templateUrl: './my-space.html',
})
export class MySpace {
  private readonly leaveRequestsService = inject(LeaveRequestsService);
  private readonly holidaysService = inject(HolidaysService);
  protected readonly currentYear = new Date().getUTCFullYear();
  private readonly loadingHolidayYears = new Set<number>();
  private readonly holidayRetryToken = signal(0);
  private readonly rangeSelectionPending = signal(false);

  protected readonly formatWorkingDaysLabel = formatWorkingDaysLabel;
  protected readonly activeView = signal<'overview' | 'requests' | 'calendar'>('overview');
  protected readonly selectedBalanceYear = signal(this.currentYear);
  private readonly balancesByYear = signal<Record<number, LeaveBalances>>({});
  private readonly loadingBalanceYears = signal<Set<number>>(new Set());
  private readonly balanceErrorsByYear = signal<Record<number, string>>({});
  protected readonly balance = computed(
    () => this.balancesByYear()[this.selectedBalanceYear()] ?? null,
  );
  protected readonly entitlementCards: Array<{
    type: EntitlementLeaveType;
    label: string;
  }> = [
    { type: 'CHILD_SICK', label: 'Child Sick' },
    { type: 'EDUCATIONAL_LEAVE', label: 'Educational Leave' },
    { type: 'FAMILY_CARE', label: 'Family Care' },
  ];
  protected readonly requests = signal<LeaveRequest[]>([]);
  protected readonly isBalanceLoading = computed(() =>
    this.loadingBalanceYears().has(this.selectedBalanceYear()),
  );
  protected readonly isRequestsLoading = signal(true);
  protected readonly balanceError = computed(
    () => this.balanceErrorsByYear()[this.selectedBalanceYear()] ?? null,
  );
  protected readonly requestsError = signal<string | null>(null);
  protected readonly isRequestModalOpen = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly backupReviewers = signal<TeamLeaderSummary[]>([]);
  protected readonly isBackupReviewersLoading = signal(false);
  protected readonly backupReviewersError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly cancellingRequestId = signal<string | null>(null);
  protected readonly confirmingRequestId = signal<string | null>(null);
  protected readonly holidayDates = signal<Set<string>>(new Set());
  protected readonly holidaysByDate = signal<Map<string, PublicHoliday>>(new Map());
  protected readonly personalCalendarHolidays = computed(() => [...this.holidaysByDate().values()]);
  protected readonly loadedHolidayYears = signal<Set<number>>(new Set());
  protected readonly isLoadingHolidays = signal(false);
  protected readonly holidayError = signal<string | null>(null);
  protected readonly dateSelectionError = signal<string | null>(null);
  protected readonly calendarMonth = signal({
    year: new Date().getUTCFullYear(),
    month: new Date().getUTCMonth(),
  });
  protected readonly existingLeaveMarkerByDate = computed(() => {
    const { year, month } = this.calendarMonth();
    const monthStart = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    const monthEnd = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
    const markerByDate = new Map<string, ExistingLeaveMarker>();

    for (const request of this.requests()) {
      if (request.status !== 'APPROVED' && request.status !== 'PENDING') {
        continue;
      }

      const requestStart = request.startDate.slice(0, 10);
      const requestEnd = request.endDate.slice(0, 10);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(requestStart) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(requestEnd) ||
        requestEnd < monthStart ||
        requestStart > monthEnd ||
        requestEnd < requestStart
      ) {
        continue;
      }

      const firstDate = requestStart < monthStart ? monthStart : requestStart;
      const lastDate = requestEnd > monthEnd ? monthEnd : requestEnd;
      const currentDate = new Date(`${firstDate}T00:00:00.000Z`);
      const finalDate = new Date(`${lastDate}T00:00:00.000Z`);

      while (currentDate <= finalDate) {
        const date = currentDate.toISOString().slice(0, 10);
        const existingMarker = markerByDate.get(date);
        if (request.status === 'APPROVED' || existingMarker?.status !== 'APPROVED') {
          const requestMarker: ExistingLeaveMarker = {
            requestId: request.id,
            status: request.status,
            part: requestPartOnDate(request, date),
          };
          if (!existingMarker) {
            markerByDate.set(date, requestMarker);
          } else {
            const preferredMarker =
              existingMarker.status === 'APPROVED' || request.status !== 'APPROVED'
                ? existingMarker
                : requestMarker;
            markerByDate.set(date, {
              ...preferredMarker,
              part:
                existingMarker.part === 'FULL_DAY' ||
                requestMarker.part === 'FULL_DAY' ||
                existingMarker.part !== requestMarker.part
                  ? 'FULL_DAY'
                  : existingMarker.part,
            });
          }
        }
        currentDate.setUTCDate(currentDate.getUTCDate() + 1);
      }
    }

    return markerByDate;
  });
  protected readonly weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  protected readonly calendarMonthLabel = computed(() =>
    new Intl.DateTimeFormat(undefined, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(this.calendarMonth().year, this.calendarMonth().month, 1))),
  );
  protected readonly calendarCells = computed(() => {
    const { year, month } = this.calendarMonth();
    const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const leadingEmptyCells = (firstWeekday + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: Array<CalendarCell | null> = Array.from({ length: 42 }, () => null);

    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
      const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      cells[leadingEmptyCells + day - 1] = {
        date,
        dayNumber: day,
        isWeekend: weekday === 0 || weekday === 6,
        leaveMarker: this.existingLeaveMarkerByDate().get(date) ?? null,
      };
    }

    return cells;
  });
  protected readonly requestDraft = signal<LeaveRequestDraft>({
    ...EMPTY_DRAFT,
  });
  protected readonly requestForm = form(this.requestDraft, (path) => {
    required(path.startDate, { message: 'Choose a start date.' });
    required(path.endDate, { message: 'Choose an end date.' });
    disabled(path.backupTeamLeaderId, {
      when: () => this.isBackupReviewersLoading() || this.backupReviewers().length === 0,
    });
  });
  protected readonly sortedRequests = computed(() =>
    [...this.requests()].sort(
      (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
    ),
  );
  protected readonly previewWorkingDays = computed(() => {
    const { startDate, endDate, startAfternoon, endMorning } = this.requestDraft();
    return calculateWorkingDays(startDate, endDate, this.holidayDates(), {
      startAfternoon,
      endMorning,
    });
  });
  protected readonly previewWorkingDayUnit = computed(() =>
    this.previewWorkingDays() === 0.5 || this.previewWorkingDays() === 1 ? 'day' : 'days',
  );
  protected readonly hasValidDateRange = computed(() => {
    const { startDate, endDate } = this.requestDraft();
    return Boolean(startDate && endDate && endDate >= startDate);
  });
  protected readonly requestBalanceYear = computed(() => {
    const startDate = this.requestDraft().startDate;
    return /^\d{4}-\d{2}-\d{2}$/.test(startDate)
      ? Number(startDate.slice(0, 4))
      : this.selectedBalanceYear();
  });
  protected readonly isRequestBalanceLoading = computed(() =>
    this.loadingBalanceYears().has(this.requestBalanceYear()),
  );
  protected readonly publicHolidayCount = computed(() => {
    const { startDate, endDate } = this.requestDraft();
    if (!this.hasValidDateRange()) {
      return 0;
    }

    return [...this.holidayDates()].filter((date) => {
      if (date < startDate || date > endDate) {
        return false;
      }
      const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      return weekday !== 0 && weekday !== 6;
    }).length;
  });
  protected readonly isSingleDaySelection = computed(() => {
    const { startDate, endDate } = this.requestDraft();
    return Boolean(startDate && endDate && startDate === endDate);
  });
  protected readonly singleDayPart = computed<SingleDayPart>(() => {
    const draft = this.requestDraft();
    if (draft.startAfternoon) {
      return 'AFTERNOON';
    }
    if (draft.endMorning) {
      return 'MORNING';
    }
    return 'FULL_DAY';
  });
  protected readonly requestHolidayDataReady = computed(() =>
    (this.selectedRequestHolidayYears().length > 0
      ? this.selectedRequestHolidayYears()
      : [this.calendarMonth().year]
    ).every((year) => this.loadedHolidayYears().has(year)),
  );
  protected readonly exceedsBalance = computed(() => {
    const draft = this.requestDraft();
    const available = this.requestTypeBalance()?.available;
    return (
      draft.type !== 'SICK' &&
      (draft.type === 'VACATION' ||
        !this.hasValidDateRange() ||
        draft.startDate.slice(0, 4) === draft.endDate.slice(0, 4)) &&
      available !== undefined &&
      this.hasValidDateRange() &&
      this.previewWorkingDays() > available
    );
  });
  protected readonly canSubmit = computed(() => {
    const draft = this.requestDraft();
    return (
      this.requestForm().valid() &&
      this.hasValidDateRange() &&
      !this.hasExistingTimeOverlap(draft.startDate, draft.endDate, draft) &&
      this.requestHolidayDataReady() &&
      this.previewWorkingDays() > 0 &&
      !this.exceedsBalance() &&
      (draft.type === 'SICK' || this.requestTypeBalance() !== null) &&
      !this.isSubmitting()
    );
  });
  protected readonly requestTypeBalance = computed<LeaveBalances | LeaveEntitlementBalance | null>(
    () => {
      const balance = this.balancesByYear()[this.requestBalanceYear()];
      const type = this.requestDraft().type;
      if (!balance || type === 'SICK') {
        return null;
      }
      return type === 'VACATION' ? balance : balance.entitlements[type];
    },
  );

  private readonly requestHolidayEffect = effect(() => {
    if (!this.isRequestModalOpen()) {
      return;
    }

    this.holidayRetryToken();
    for (const year of this.requestHolidayYears()) {
      this.loadHolidayYear(year);
    }
  });

  private readonly requestBalanceEffect = effect(() => {
    if (!this.isRequestModalOpen() || this.requestDraft().type === 'SICK') {
      return;
    }

    this.loadBalance(this.requestBalanceYear());
  });

  constructor() {
    this.refreshData();
  }

  protected refreshData(): void {
    this.loadBalance(this.selectedBalanceYear(), true);
    this.loadRequests();
  }

  protected previousBalanceYear(): void {
    const year = this.selectedBalanceYear();
    if (year > this.currentYear) {
      this.selectBalanceYear(year - 1);
    }
  }

  protected nextBalanceYear(): void {
    this.selectBalanceYear(this.selectedBalanceYear() + 1);
  }

  protected retryRequestBalance(): void {
    this.loadBalance(this.requestBalanceYear(), true);
  }

  protected openRequestModal(): void {
    this.requestDraft.set({ ...EMPTY_DRAFT });
    this.rangeSelectionPending.set(false);
    this.calendarMonth.set({
      year: new Date().getUTCFullYear(),
      month: new Date().getUTCMonth(),
    });
    this.submitError.set(null);
    this.loadBackupReviewers();
    this.dateSelectionError.set(null);
    this.isRequestModalOpen.set(true);
  }

  protected retryBackupReviewers(): void {
    this.loadBackupReviewers();
  }

  protected changeCalendarMonth(monthOffset: number): void {
    const currentMonth = this.calendarMonth();
    const nextMonth = new Date(Date.UTC(currentMonth.year, currentMonth.month + monthOffset, 1));
    this.calendarMonth.set({
      year: nextMonth.getUTCFullYear(),
      month: nextMonth.getUTCMonth(),
    });
  }

  protected selectCalendarDate(date: string): void {
    const draft = this.requestDraft();
    const startsNewSelection = !draft.startDate || !this.rangeSelectionPending();
    const startDate = startsNewSelection ? date : date < draft.startDate ? date : draft.startDate;
    const endDate = startsNewSelection ? date : date < draft.startDate ? draft.startDate : date;
    const boundaryFlags = this.availableBoundaryFlags(startDate, endDate);
    if (!boundaryFlags) {
      this.dateSelectionError.set(
        'That date or range overlaps existing leave. Only the unoccupied half of a half-day can be requested.',
      );
      return;
    }

    this.requestDraft.update((currentDraft) => ({
      ...currentDraft,
      startDate,
      endDate,
      ...boundaryFlags,
    }));
    this.rangeSelectionPending.set(startsNewSelection);
    this.dateSelectionError.set(null);
  }

  protected clearDateSelection(): void {
    this.requestDraft.update((draft) => ({
      ...draft,
      startDate: '',
      endDate: '',
      startAfternoon: false,
      endMorning: false,
    }));
    this.rangeSelectionPending.set(false);
    this.dateSelectionError.set(null);
  }

  protected setSingleDayPart(part: SingleDayPart): void {
    const draft = this.requestDraft();
    const boundaryFlags = {
      startAfternoon: part === 'AFTERNOON',
      endMorning: part === 'MORNING',
    };
    if (this.hasExistingTimeOverlap(draft.startDate, draft.endDate, boundaryFlags)) {
      this.dateSelectionError.set('That half of the day is already covered by existing leave.');
      return;
    }

    this.requestDraft.update((draft) => ({
      ...draft,
      ...boundaryFlags,
    }));
    this.dateSelectionError.set(null);
  }

  protected isSingleDayPartAvailable(part: SingleDayPart): boolean {
    const draft = this.requestDraft();
    return !this.hasExistingTimeOverlap(draft.startDate, draft.endDate, {
      startAfternoon: part === 'AFTERNOON',
      endMorning: part === 'MORNING',
    });
  }

  protected setStartAfternoon(enabled: boolean): void {
    const draft = this.requestDraft();
    const boundaryFlags = { ...draft, startAfternoon: enabled };
    if (this.hasExistingTimeOverlap(draft.startDate, draft.endDate, boundaryFlags)) {
      this.dateSelectionError.set('That half of the day is already covered by existing leave.');
      return;
    }

    this.requestDraft.update((draft) => ({
      ...draft,
      startAfternoon: enabled,
    }));
    this.dateSelectionError.set(null);
  }

  protected isStartAfternoonAvailable(enabled: boolean): boolean {
    const draft = this.requestDraft();
    return !this.hasExistingTimeOverlap(draft.startDate, draft.endDate, {
      ...draft,
      startAfternoon: enabled,
    });
  }

  protected setEndMorning(enabled: boolean): void {
    const draft = this.requestDraft();
    const boundaryFlags = { ...draft, endMorning: enabled };
    if (this.hasExistingTimeOverlap(draft.startDate, draft.endDate, boundaryFlags)) {
      this.dateSelectionError.set('That half of the day is already covered by existing leave.');
      return;
    }

    this.requestDraft.update((draft) => ({
      ...draft,
      endMorning: enabled,
    }));
    this.dateSelectionError.set(null);
  }

  protected isEndMorningAvailable(enabled: boolean): boolean {
    const draft = this.requestDraft();
    return !this.hasExistingTimeOverlap(draft.startDate, draft.endDate, {
      ...draft,
      endMorning: enabled,
    });
  }

  protected isDateInSelection(date: string): boolean {
    const { startDate, endDate } = this.requestDraft();
    return Boolean(startDate && endDate && date >= startDate && date <= endDate);
  }

  protected isDateAtSelectionEdge(date: string): boolean {
    const { startDate, endDate } = this.requestDraft();
    return date === startDate || date === endDate;
  }

  protected selectionFillPart(date: string): LeaveDayPart | null {
    return this.selectionPart(date);
  }

  protected calendarFillClass(day: CalendarCell, isSelection: boolean): string {
    if (isSelection) {
      return this.isDateAtSelectionEdge(day.date) ? 'bg-violet-700' : 'bg-violet-100';
    }
    return day.leaveMarker?.status === 'APPROVED' ? 'bg-emerald-100' : 'bg-amber-100';
  }

  protected calendarFillLeft(day: CalendarCell, part: LeaveDayPart, isSelection: boolean): string {
    if (part === 'AFTERNOON') {
      return '50%';
    }
    if (isSelection) {
      return '0';
    }
    return this.isConnectedLeave(day, -1) ? '-0.25rem' : '0';
  }

  protected calendarFillRight(day: CalendarCell, part: LeaveDayPart, isSelection: boolean): string {
    if (part === 'MORNING') {
      return '50%';
    }
    if (isSelection) {
      return '0';
    }
    return this.isConnectedLeave(day, 1) ? '-0.25rem' : '0';
  }

  protected calendarFillRoundedLeft(
    day: CalendarCell,
    part: LeaveDayPart,
    isSelection: boolean,
  ): boolean {
    return part === 'AFTERNOON' || isSelection || !this.isConnectedLeave(day, -1);
  }

  protected calendarFillRoundedRight(
    day: CalendarCell,
    part: LeaveDayPart,
    isSelection: boolean,
  ): boolean {
    return part === 'MORNING' || isSelection || !this.isConnectedLeave(day, 1);
  }

  protected isDateUnavailable(day: CalendarCell): boolean {
    return day.leaveMarker?.part === 'FULL_DAY';
  }

  private selectionPart(date: string): LeaveDayPart | null {
    const draft = this.requestDraft();
    if (!draft.startDate || !draft.endDate || date < draft.startDate || date > draft.endDate) {
      return null;
    }

    if (draft.startDate === draft.endDate) {
      return draft.startAfternoon ? 'AFTERNOON' : draft.endMorning ? 'MORNING' : 'FULL_DAY';
    }
    if (date === draft.startDate && draft.startAfternoon) {
      return 'AFTERNOON';
    }
    if (date === draft.endDate && draft.endMorning) {
      return 'MORNING';
    }
    return 'FULL_DAY';
  }

  private isConnectedLeave(day: CalendarCell, direction: -1 | 1): boolean {
    const marker = day.leaveMarker;
    if (!marker) {
      return false;
    }

    const weekday = (new Date(`${day.date}T00:00:00.000Z`).getUTCDay() + 6) % 7;
    if ((direction === -1 && weekday === 0) || (direction === 1 && weekday === 6)) {
      return false;
    }

    const adjacentDate = new Date(`${day.date}T00:00:00.000Z`);
    adjacentDate.setUTCDate(adjacentDate.getUTCDate() + direction);
    const adjacentMarker = this.existingLeaveMarkerByDate().get(
      adjacentDate.toISOString().slice(0, 10),
    );
    return adjacentMarker?.requestId === marker.requestId;
  }

  private availableBoundaryFlags(startDate: string, endDate: string): LeaveBoundaryFlags | null {
    const options: LeaveBoundaryFlags[] = [
      { startAfternoon: false, endMorning: false },
      { startAfternoon: true, endMorning: false },
      { startAfternoon: false, endMorning: true },
      { startAfternoon: true, endMorning: true },
    ];
    return (
      options.find(
        (flags) =>
          !(startDate === endDate && flags.startAfternoon && flags.endMorning) &&
          !this.hasExistingTimeOverlap(startDate, endDate, flags),
      ) ?? null
    );
  }

  private hasExistingTimeOverlap(
    startDate: string,
    endDate: string,
    boundaryFlags: LeaveBoundaryFlags,
  ): boolean {
    if (!startDate || !endDate || endDate < startDate) {
      return false;
    }

    return this.requests().some((request) => {
      if (request.status !== 'APPROVED' && request.status !== 'PENDING') {
        return false;
      }
      const requestStart = request.startDate.slice(0, 10);
      const requestEnd = request.endDate.slice(0, 10);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(requestStart) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(requestEnd) ||
        requestEnd < requestStart ||
        requestEnd < startDate ||
        requestStart > endDate
      ) {
        return false;
      }

      const overlapStart = requestStart > startDate ? requestStart : startDate;
      const overlapEnd = requestEnd < endDate ? requestEnd : endDate;
      const overlapDays =
        (Date.parse(`${overlapEnd}T00:00:00.000Z`) - Date.parse(`${overlapStart}T00:00:00.000Z`)) /
        86_400_000;
      if (overlapDays > 1) {
        return true;
      }

      const overlappingDates =
        overlapStart === overlapEnd ? [overlapStart] : [overlapStart, overlapEnd];
      return overlappingDates.some((date) => {
        const existingPart = requestPartOnDate(request, date);
        const requestedPart = this.requestPartOnDate(date, startDate, endDate, boundaryFlags);
        return (
          existingPart === 'FULL_DAY' ||
          requestedPart === 'FULL_DAY' ||
          existingPart === requestedPart
        );
      });
    });
  }

  private requestPartOnDate(
    date: string,
    startDate: string,
    endDate: string,
    boundaryFlags: LeaveBoundaryFlags,
  ): LeaveDayPart {
    if (startDate === endDate) {
      return boundaryFlags.startAfternoon
        ? 'AFTERNOON'
        : boundaryFlags.endMorning
          ? 'MORNING'
          : 'FULL_DAY';
    }
    if (date === startDate && boundaryFlags.startAfternoon) {
      return 'AFTERNOON';
    }
    if (date === endDate && boundaryFlags.endMorning) {
      return 'MORNING';
    }
    return 'FULL_DAY';
  }

  protected isToday(date: string): boolean {
    return date === new Date().toISOString().slice(0, 10);
  }

  protected holidayName(date: string): string | null {
    const holiday = this.holidaysByDate().get(date);
    return holiday ? holiday.localName || holiday.name : null;
  }

  protected calendarDateTitle(date: string): string | null {
    const details: string[] = [];
    const marker = this.existingLeaveMarkerByDate().get(date);
    if (marker?.status === 'APPROVED') {
      details.push('Approved leave');
    } else if (marker?.status === 'PENDING') {
      details.push('Pending leave request');
    }
    if (marker) {
      if (marker.part === 'FULL_DAY') {
        details.push('Not selectable for this request');
      } else if (marker.part === 'AFTERNOON') {
        details.push('Afternoon already booked; morning available');
      } else {
        details.push('Morning already booked; afternoon available');
      }
    }
    const holiday = this.holidayName(date);
    if (holiday) {
      details.push(`Public holiday: ${holiday}`);
    }
    return details.length > 0 ? details.join(' · ') : null;
  }

  protected calendarDateLabel(date: string): string {
    const label = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00.000Z`));
    const title = this.calendarDateTitle(date);
    return title ? `${label}, ${title.replaceAll(' · ', ', ')}` : label;
  }

  protected dateOnlyTimestamp(date: string): string {
    return `${date}T00:00:00.000Z`;
  }

  protected closeRequestModal(): void {
    if (!this.isSubmitting()) {
      this.isRequestModalOpen.set(false);
      this.submitError.set(null);
    }
  }

  protected submitRequest(event: SubmitEvent): void {
    event.preventDefault();
    this.requestForm().markAsTouched();

    if (!this.canSubmit()) {
      return;
    }

    const draft = this.requestDraft();
    const payload: CreateLeaveRequestPayload = {
      type: draft.type,
      startDate: draft.startDate,
      endDate: draft.endDate,
      startAfternoon: draft.startAfternoon,
      endMorning: draft.endMorning,
      ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}),
      ...(draft.backupTeamLeaderId ? { backupTeamLeaderId: draft.backupTeamLeaderId } : {}),
    };

    this.submitError.set(null);
    this.isSubmitting.set(true);
    this.leaveRequestsService
      .createRequest(payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.isRequestModalOpen.set(false);
          this.successMessage.set('Your leave request has been submitted.');
          this.balancesByYear.set({});
          this.refreshData();
        },
        error: (error: unknown) => {
          this.submitError.set(this.getErrorMessage(error));
        },
      });
  }

  protected requestCancellation(request: LeaveRequest): void {
    if (request.status !== 'PENDING') {
      return;
    }

    this.confirmingRequestId.update((currentId) => (currentId === request.id ? null : request.id));
  }

  protected cancelRequest(request: LeaveRequest): void {
    if (request.status !== 'PENDING') {
      return;
    }

    this.cancellingRequestId.set(request.id);
    this.leaveRequestsService
      .cancelRequest(request.id)
      .pipe(finalize(() => this.cancellingRequestId.set(null)))
      .subscribe({
        next: () => {
          this.confirmingRequestId.set(null);
          this.successMessage.set('Your leave request has been cancelled.');
          this.balancesByYear.set({});
          this.refreshData();
        },
        error: (error: unknown) => {
          this.requestsError.set(this.getErrorMessage(error));
          this.confirmingRequestId.set(null);
        },
      });
  }

  protected dismissSuccessMessage(): void {
    this.successMessage.set(null);
  }

  protected retryPublicHolidays(): void {
    this.holidayError.set(null);
    this.holidayRetryToken.update((token) => token + 1);
  }

  protected loadPersonalCalendarHolidays(years: number[]): void {
    for (const year of years) {
      this.loadHolidayYear(year);
    }
  }

  protected retryPersonalCalendarHolidays(years: number[]): void {
    this.holidayError.set(null);
    this.holidayRetryToken.update((token) => token + 1);
    this.loadPersonalCalendarHolidays(years);
  }

  protected dismissCancellationConfirmation(): void {
    this.confirmingRequestId.set(null);
  }

  protected typeLabel(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'Vacation';
      case 'PERSONAL':
        return 'Personal Day';
      case 'SICK':
        return 'Sick Leave';
      case 'CHILD_SICK':
        return 'Child Sick';
      case 'EDUCATIONAL_LEAVE':
        return 'Educational Leave';
      case 'FAMILY_CARE':
        return 'Family Care';
    }
  }

  protected typeClass(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'bg-indigo-50 text-indigo-700';
      case 'PERSONAL':
        return 'bg-violet-50 text-violet-700';
      case 'SICK':
        return 'bg-sky-50 text-sky-700';
      case 'CHILD_SICK':
        return 'bg-rose-50 text-rose-700';
      case 'EDUCATIONAL_LEAVE':
        return 'bg-amber-50 text-amber-700';
      case 'FAMILY_CARE':
        return 'bg-teal-50 text-teal-700';
    }
  }

  protected typeDescription(type: RequestableLeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'Deducted from your annual vacation balance';
      case 'SICK':
        return 'Unlimited and does not deduct from an annual balance';
      case 'CHILD_SICK':
      case 'EDUCATIONAL_LEAVE':
      case 'FAMILY_CARE':
        return 'Deducted from your annual entitlement';
    }
  }

  protected statusClass(status: LeaveStatus): string {
    switch (status) {
      case 'PENDING':
        return 'bg-amber-50 text-amber-700';
      case 'APPROVED':
        return 'bg-emerald-50 text-emerald-700';
      case 'REJECTED':
        return 'bg-rose-50 text-rose-700';
      case 'CANCELLED':
        return 'bg-slate-100 text-slate-600';
    }
  }

  protected trackRequest(_index: number, request: LeaveRequest): string {
    return request.id;
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.isRequestModalOpen()) {
      this.closeRequestModal();
    }
  }

  private selectBalanceYear(year: number): void {
    this.selectedBalanceYear.set(year);
    this.clearBalanceError(year);
    this.loadBalance(year);
  }

  private loadBalance(year: number, force = false): void {
    if (this.loadingBalanceYears().has(year)) {
      return;
    }
    if (!force && this.balancesByYear()[year]) {
      return;
    }

    this.clearBalanceError(year);
    this.loadingBalanceYears.update((years) => new Set(years).add(year));
    this.leaveRequestsService
      .getMyBalance(year)
      .pipe(
        finalize(() =>
          this.loadingBalanceYears.update((years) => {
            const nextYears = new Set(years);
            nextYears.delete(year);
            return nextYears;
          }),
        ),
      )
      .subscribe({
        next: (balance) =>
          this.balancesByYear.update((balances) => ({
            ...balances,
            [year]: balance,
          })),
        error: (error: unknown) => {
          this.balanceErrorsByYear.update((errors) => ({
            ...errors,
            [year]: this.getErrorMessage(error),
          }));
        },
      });
  }

  private clearBalanceError(year: number): void {
    this.balanceErrorsByYear.update((errors) => {
      const nextErrors = { ...errors };
      delete nextErrors[year];
      return nextErrors;
    });
  }

  private loadBackupReviewers(): void {
    this.isBackupReviewersLoading.set(true);
    this.backupReviewersError.set(null);
    this.leaveRequestsService
      .getBackupReviewers()
      .pipe(finalize(() => this.isBackupReviewersLoading.set(false)))
      .subscribe({
        next: (reviewers) => this.backupReviewers.set(reviewers),
        error: (error: unknown) => {
          this.backupReviewersError.set(this.getErrorMessage(error));
        },
      });
  }

  private selectedRequestHolidayYears(): number[] {
    const draft = this.requestDraft();
    const years = [draft.startDate, draft.endDate]
      .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
      .map((date) => Number(date.slice(0, 4)))
      .filter((year) => year >= 1 && year <= 9999);

    return [...new Set(years)];
  }

  private requestHolidayYears(): number[] {
    return [...new Set([this.calendarMonth().year, ...this.selectedRequestHolidayYears()])];
  }

  private loadHolidayYear(year: number): void {
    if (this.loadedHolidayYears().has(year) || this.loadingHolidayYears.has(year)) {
      return;
    }

    this.loadingHolidayYears.add(year);
    this.isLoadingHolidays.set(true);
    this.holidayError.set(null);
    this.holidaysService
      .getPublicHolidays(year)
      .pipe(
        finalize(() => {
          this.loadingHolidayYears.delete(year);
          this.isLoadingHolidays.set(this.loadingHolidayYears.size > 0);
        }),
      )
      .subscribe({
        next: (holidays: PublicHoliday[]) => {
          const nextDates = new Set(this.holidayDates());
          const nextHolidaysByDate = new Map(this.holidaysByDate());
          for (const holiday of holidays) {
            nextDates.add(holiday.date);
            nextHolidaysByDate.set(holiday.date, holiday);
          }
          this.holidayDates.set(nextDates);
          this.holidaysByDate.set(nextHolidaysByDate);
          this.loadedHolidayYears.update((years) => new Set(years).add(year));
        },
        error: (error: unknown) => {
          this.holidayError.set(this.getErrorMessage(error));
        },
      });
  }

  private loadRequests(): void {
    this.isRequestsLoading.set(true);
    this.requestsError.set(null);
    this.leaveRequestsService
      .getMyRequests()
      .pipe(finalize(() => this.isRequestsLoading.set(false)))
      .subscribe({
        next: (requests) => this.requests.set(requests),
        error: (error: unknown) => {
          this.requestsError.set(this.getErrorMessage(error));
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
