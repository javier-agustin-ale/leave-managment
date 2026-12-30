import { DatePipe } from '@angular/common';
import { Component, computed, input, OnInit, output, signal } from '@angular/core';
import { LeaveRequest, LeaveType } from '../../../core/models/models';
import { PublicHoliday } from '../../../core/services/holidays.service';
import { formatWorkingDaysLabel } from '../../../shared/utils/working-days.util';
import {
  buildPersonalCalendarWeeks,
  PersonalCalendarEvent,
  PersonalCalendarWeek,
} from './personal-leave-calendar.utils';

@Component({
  selector: 'app-personal-leave-calendar',
  imports: [DatePipe],
  templateUrl: './personal-leave-calendar.html',
})
export class PersonalLeaveCalendar implements OnInit {
  readonly requests = input.required<LeaveRequest[]>();
  readonly holidays = input<PublicHoliday[]>([]);
  readonly isLoading = input(false);
  readonly error = input<string | null>(null);
  readonly isHolidayLoading = input(false);
  readonly holidayError = input<string | null>(null);
  readonly retry = output<void>();
  readonly visibleHolidayYearsChange = output<number[]>();
  readonly retryHolidays = output<number[]>();

  protected readonly month = signal({
    year: new Date().getUTCFullYear(),
    month: new Date().getUTCMonth(),
  });
  protected readonly selectedRequestId = signal<string | null>(null);
  protected readonly weeks = computed(() =>
    buildPersonalCalendarWeeks(
      this.month().year,
      this.month().month,
      this.requests(),
      undefined,
      this.holidays(),
    ),
  );
  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat(undefined, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(this.month().year, this.month().month, 1))),
  );
  protected readonly selectedRequest = computed(
    () =>
      this.requests().find(
        (request) =>
          request.id === this.selectedRequestId() &&
          (request.status === 'APPROVED' || request.status === 'PENDING'),
      ) ?? null,
  );
  protected readonly formatWorkingDaysLabel = formatWorkingDaysLabel;
  protected readonly weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  ngOnInit(): void {
    this.emitVisibleHolidayYears();
  }

  protected changeMonth(offset: number): void {
    const currentMonth = this.month();
    const nextMonth = new Date(Date.UTC(currentMonth.year, currentMonth.month + offset, 1));
    this.month.set({
      year: nextMonth.getUTCFullYear(),
      month: nextMonth.getUTCMonth(),
    });
    this.emitVisibleHolidayYears();
  }

  protected goToToday(): void {
    const today = new Date();
    this.month.set({
      year: today.getUTCFullYear(),
      month: today.getUTCMonth(),
    });
    this.emitVisibleHolidayYears();
  }

  protected selectRequest(requestId: string): void {
    this.selectedRequestId.set(requestId);
  }

  protected calendarRows(week: PersonalCalendarWeek): string {
    return `auto repeat(${week.laneCount}, minmax(2.5rem, auto))`;
  }

  protected holidayLabel(date: string, localName: string, name: string): string {
    const label = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00.000Z`));
    return `${label}, public holiday: ${localName || name}`;
  }

  protected retryVisibleHolidays(): void {
    this.retryHolidays.emit(this.visibleHolidayYears());
  }

  protected calendarEventLabel(event: PersonalCalendarEvent): string {
    const continuation = event.continuesBefore ? 'Continued leave. ' : '';
    return `${continuation}${this.typeLabel(event.request.type)}, ${event.request.status.toLowerCase()}. ${event.request.startDate.slice(0, 10)} to ${event.request.endDate.slice(0, 10)}. Select for details.`;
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

  protected hasVisibleRequests(): boolean {
    return this.requests().some(
      (request) => request.status === 'APPROVED' || request.status === 'PENDING',
    );
  }

  private visibleHolidayYears(): number[] {
    return [
      ...new Set(
        this.weeks().flatMap((week) => week.dates.map((day) => Number(day.date.slice(0, 4)))),
      ),
    ];
  }

  private emitVisibleHolidayYears(): void {
    this.visibleHolidayYearsChange.emit(this.visibleHolidayYears());
  }
}
