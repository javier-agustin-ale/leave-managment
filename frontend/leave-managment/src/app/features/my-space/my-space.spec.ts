import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { LeaveBalances, LeaveRequest, LeaveStatus } from '../../core/models/models';
import { MySpace } from './my-space';

function firstMondayOfCurrentMonth(): string {
  const now = new Date();
  for (let day = 1; day <= 7; day += 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day));
    if (date.getUTCDay() === 1) {
      return date.toISOString().slice(0, 10);
    }
  }
  throw new Error('No Monday found in the current month');
}

function addDays(dateValue: string, days: number): string {
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function makeBalance(overrides: Partial<LeaveBalances> = {}): LeaveBalances {
  return {
    allowance: 20,
    used: 0,
    pending: 0,
    available: 20,
    entitlements: {
      CHILD_SICK: { allowance: 0, used: 0, pending: 0, available: 0 },
      EDUCATIONAL_LEAVE: { allowance: 5, used: 0, pending: 0, available: 5 },
      FAMILY_CARE: { allowance: 10, used: 0, pending: 0, available: 10 },
    },
    ...overrides,
  };
}

describe('MySpace request calendar', () => {
  let httpTestingController: HttpTestingController;
  const leaveEndpoint = `${environment.apiUrl}/leave-requests`;
  const holidaysEndpoint = `${environment.apiUrl}/holidays`;
  const currentYear = new Date().getUTCFullYear();

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MySpace],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  function makeRequest(
    id: string,
    status: LeaveStatus,
    startDate: string,
    endDate: string,
  ): LeaveRequest {
    return {
      id,
      userId: 'user-id',
      type: 'VACATION',
      startDate: `${startDate}T00:00:00.000Z`,
      endDate: `${endDate}T00:00:00.000Z`,
      startAfternoon: false,
      endMorning: false,
      workingDays: 1,
      reason: null,
      reviewerComment: null,
      status,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
  }

  function createPage(requests: LeaveRequest[] = [], balance: LeaveBalances = makeBalance()) {
    const fixture = TestBed.createComponent(MySpace);
    fixture.detectChanges();
    httpTestingController
      .expectOne(`${leaveEndpoint}/my-balance?year=${currentYear}`)
      .flush(balance);
    httpTestingController.expectOne(`${leaveEndpoint}/my-requests`).flush(requests);
    fixture.detectChanges();
    return fixture;
  }

  function openRequestModal(
    fixture: ReturnType<typeof createPage>,
    backupReviewers: Array<{ id: string; fullName: string }> = [],
  ): void {
    const requestButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Request Leave'));
    expect(requestButton).toBeDefined();
    requestButton?.click();
    fixture.detectChanges();
    httpTestingController.expectOne(`${leaveEndpoint}/backup-reviewers`).flush(backupReviewers);
  }

  function selectView(
    fixture: ReturnType<typeof createPage>,
    label: 'Overview' | 'Requests' | 'My Calendar',
  ): void {
    const tab = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === label);
    expect(tab).toBeDefined();
    tab?.click();
    fixture.detectChanges();
  }

  function loadHolidays(year: number, dates: string[] = []): void {
    httpTestingController.expectOne(`${holidaysEndpoint}?year=${year}`).flush(
      dates.map((date) => ({
        date,
        localName: 'Regional holiday',
        name: 'Public holiday',
      })),
    );
  }

  function loadVisibleCalendarHolidays(holidayDate?: string): void {
    const holidayRequests = httpTestingController.match(
      (request) => request.url === holidaysEndpoint && request.params.has('year'),
    );
    expect(holidayRequests.length).toBeGreaterThan(0);
    for (const request of holidayRequests) {
      const year = Number(request.request.params.get('year'));
      request.flush(
        holidayDate && Number(holidayDate.slice(0, 4)) === year
          ? [{ date: holidayDate, localName: 'Regional holiday', name: 'Public holiday' }]
          : [],
      );
    }
  }

  function clickDate(fixture: ReturnType<typeof createPage>, date: string): void {
    const button = fixture.nativeElement.querySelector(
      `button[data-date="${date}"]`,
    ) as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    button?.click();
    fixture.detectChanges();
  }

  function clickHalfDay(fixture: ReturnType<typeof createPage>, mode: string): void {
    const button = fixture.nativeElement.querySelector(
      `button[data-half-day="${mode}"]`,
    ) as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    button?.click();
    fixture.detectChanges();
  }

  function submitButton(fixture: ReturnType<typeof createPage>): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
  }

  function flushRefresh(fixture: ReturnType<typeof createPage>): void {
    httpTestingController
      .expectOne(`${leaveEndpoint}/my-balance?year=${currentYear}`)
      .flush(makeBalance());
    httpTestingController.expectOne(`${leaveEndpoint}/my-requests`).flush([]);
    fixture.detectChanges();
  }

  it('opens the personal calendar with the current user requests', () => {
    const leaveDate = firstMondayOfCurrentMonth();
    const fixture = createPage([
      makeRequest('personal-approved', 'APPROVED', leaveDate, addDays(leaveDate, 1)),
    ]);

    selectView(fixture, 'My Calendar');
    loadVisibleCalendarHolidays();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-personal-leave-calendar')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector(
        'app-personal-leave-calendar button[aria-label^="Vacation, approved"]',
      ),
    ).not.toBeNull();
  });

  it('separates the three views and keeps Request Leave available on each tab', () => {
    const fixture = createPage();
    const requestButton = (): HTMLButtonElement | undefined =>
      Array.from(
        fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
      ).find((button) => button.textContent?.includes('Request Leave'));

    expect(fixture.nativeElement.querySelector('[aria-label="Balance year"]')).not.toBeNull();
    expect(requestButton()).toBeDefined();

    selectView(fixture, 'Requests');
    expect(fixture.nativeElement.textContent).toContain('My leave requests');
    expect(fixture.nativeElement.querySelector('[aria-label="Balance year"]')).toBeNull();
    expect(requestButton()).toBeDefined();

    selectView(fixture, 'My Calendar');
    loadVisibleCalendarHolidays();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-personal-leave-calendar')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Balance year"]')).toBeNull();
    expect(requestButton()).toBeDefined();

    selectView(fixture, 'Overview');
    expect(fixture.nativeElement.querySelector('[aria-label="Balance year"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-personal-leave-calendar')).toBeNull();
  });

  it('loads administrator-configured public holidays and marks them in My Calendar', () => {
    const fixture = createPage();
    const holidayDate = firstMondayOfCurrentMonth();

    selectView(fixture, 'My Calendar');
    loadVisibleCalendarHolidays(holidayDate);
    fixture.detectChanges();

    const holidayCell = fixture.nativeElement.querySelector(
      `div[aria-label*="public holiday: Regional holiday"]`,
    ) as HTMLDivElement | null;
    expect(holidayCell).not.toBeNull();
    expect(holidayCell?.classList.contains('bg-sky-50')).toBe(true);
    expect(holidayCell?.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('marks administrator-configured public holidays and excludes them from totals', () => {
    const fixture = createPage();
    openRequestModal(fixture);

    const year = new Date().getUTCFullYear();
    const holidayDate = firstMondayOfCurrentMonth();
    loadHolidays(year, [holidayDate]);
    fixture.detectChanges();

    const holidayCell = fixture.nativeElement.querySelector(
      `button[data-date="${holidayDate}"]`,
    ) as HTMLButtonElement;
    expect(holidayCell.classList.contains('bg-sky-50')).toBe(true);
    expect(holidayCell.title).toContain('Regional holiday');

    clickDate(fixture, holidayDate);
    clickDate(fixture, addDays(holidayDate, 1));

    const summary = fixture.nativeElement.querySelector(
      '.border-violet-100.bg-violet-50',
    ) as HTMLElement;
    expect(summary.textContent).toContain('1');
    expect(summary.textContent).toContain('working day');
    expect(summary.textContent).toContain('Weekends and public holidays are never counted');
    expect(submitButton(fixture).disabled).toBe(false);
  });

  it('displays selected date-only values without shifting them in UTC+ time zones', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    try {
      const fixture = createPage();
      openRequestModal(fixture);
      loadHolidays(currentYear);

      const startDate = firstMondayOfCurrentMonth();
      const endDate = addDays(startDate, 1);
      clickDate(fixture, startDate);
      clickDate(fixture, endDate);

      const formatDateLabel = (date: string): string => {
        const utcDate = new Date(`${date}T00:00:00.000Z`);
        const weekday = new Intl.DateTimeFormat('en-US', {
          weekday: 'short',
          timeZone: 'UTC',
        }).format(utcDate);
        const day = new Intl.DateTimeFormat('en-US', {
          day: 'numeric',
          timeZone: 'UTC',
        }).format(utcDate);
        const month = new Intl.DateTimeFormat('en-US', {
          month: 'short',
          timeZone: 'UTC',
        }).format(utcDate);
        return `${weekday}, ${day} ${month}`;
      };
      const summary = fixture.nativeElement.querySelector(
        '.border-violet-100.bg-violet-50',
      ) as HTMLElement;
      const legends = Array.from(
        fixture.nativeElement.querySelectorAll('legend') as NodeListOf<HTMLElement>,
      ).map((legend) => legend.textContent?.replace(/\s+/g, ' ').trim());

      expect(summary.textContent).toContain(
        `${formatDateLabel(startDate)} → ${formatDateLabel(endDate)}`,
      );
      expect(legends).toContain(`First day · ${formatDateLabel(startDate)}`);
      expect(legends).toContain(`Last day · ${formatDateLabel(endDate)}`);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('shows annual entitlement balances and prevents requests beyond available days', () => {
    const balance = makeBalance({
      entitlements: {
        CHILD_SICK: { allowance: 30, used: 0, pending: 0, available: 30 },
        EDUCATIONAL_LEAVE: { allowance: 5, used: 0, pending: 1, available: 4 },
        FAMILY_CARE: { allowance: 10, used: 0, pending: 0, available: 10 },
      },
    });
    const fixture = createPage([], balance);
    expect(fixture.nativeElement.textContent).toContain('Educational Leave');
    expect(fixture.nativeElement.textContent).toContain('4');

    openRequestModal(fixture);
    const year = new Date().getUTCFullYear();
    loadHolidays(year);
    const educationLeave = fixture.nativeElement.querySelector(
      'input[type="radio"][value="EDUCATIONAL_LEAVE"]',
    ) as HTMLInputElement;
    educationLeave.click();
    fixture.detectChanges();

    const startDate = firstMondayOfCurrentMonth();
    clickDate(fixture, startDate);
    clickDate(fixture, addDays(startDate, 4));

    expect(fixture.nativeElement.textContent).toContain('Exceeds your available balance of 4 days');
    expect(submitButton(fixture).disabled).toBe(true);
  });

  it('navigates balance years without allowing years before the current year', () => {
    const fixture = createPage();
    const previousButton = fixture.nativeElement.querySelector(
      'button[aria-label="Previous year"]',
    ) as HTMLButtonElement;
    const nextButton = fixture.nativeElement.querySelector(
      'button[aria-label="Next year"]',
    ) as HTMLButtonElement;
    expect(previousButton.disabled).toBe(true);

    nextButton.click();
    fixture.detectChanges();
    httpTestingController
      .expectOne(`${leaveEndpoint}/my-balance?year=${currentYear + 1}`)
      .flush(makeBalance({ allowance: 25, available: 25 }));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(String(currentYear + 1));
    expect(previousButton.disabled).toBe(false);

    previousButton.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(String(currentYear));
    expect(previousButton.disabled).toBe(true);
  });

  it('loads the balance for the year selected in a leave request', () => {
    const fixture = createPage();
    openRequestModal(fixture);
    loadHolidays(currentYear);

    const monthsUntilNextYear = 12 - new Date().getUTCMonth();
    const nextMonthButton = fixture.nativeElement.querySelector(
      'button[aria-label="Next month"]',
    ) as HTMLButtonElement;
    for (let month = 0; month < monthsUntilNextYear; month += 1) {
      nextMonthButton.click();
      fixture.detectChanges();
    }

    loadHolidays(currentYear + 1);
    const nextYearDate = Array.from(
      fixture.nativeElement.querySelectorAll('button[data-date]') as NodeListOf<HTMLButtonElement>,
    ).find((button) => {
      const date = button.getAttribute('data-date') ?? '';
      const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      return date.startsWith(`${currentYear + 1}-`) && weekday >= 1 && weekday <= 5;
    });
    expect(nextYearDate).toBeDefined();
    nextYearDate?.click();
    fixture.detectChanges();

    httpTestingController
      .expectOne(`${leaveEndpoint}/my-balance?year=${currentYear + 1}`)
      .flush(makeBalance({ allowance: 25, available: 25 }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('24 of 25 days');
  });

  it('shows the selected leave type as the only selected pill', () => {
    const fixture = createPage();
    openRequestModal(fixture);
    loadHolidays(currentYear);

    const vacation = fixture.nativeElement.querySelector(
      'input[type="radio"][value="VACATION"]',
    ) as HTMLInputElement;
    const educationalLeave = fixture.nativeElement.querySelector(
      'input[type="radio"][value="EDUCATIONAL_LEAVE"]',
    ) as HTMLInputElement;
    const vacationPill = vacation.nextElementSibling as HTMLElement;
    const educationalLeavePill = educationalLeave.nextElementSibling as HTMLElement;

    expect(vacationPill.classList.contains('bg-white')).toBe(false);
    educationalLeave.click();
    fixture.detectChanges();

    expect(educationalLeave.checked).toBe(true);
    expect(vacation.checked).toBe(false);
    expect(vacationPill.classList.contains('bg-white')).toBe(false);
    expect(vacationPill.classList.contains('text-violet-700')).toBe(false);
    expect(vacationPill.classList.contains('shadow-sm')).toBe(false);
    expect(vacationPill.classList.contains('ring-1')).toBe(false);
    expect(educationalLeavePill.classList.contains('bg-white')).toBe(false);
  });

  it('marks approved leave, pending requests, and weekends distinctly', () => {
    const approvedStart = firstMondayOfCurrentMonth();
    const approvedEnd = addDays(approvedStart, 1);
    const pendingDate = addDays(approvedStart, 7);
    const rejectedDate = addDays(approvedStart, 14);
    const fixture = createPage([
      makeRequest('approved', 'APPROVED', approvedStart, approvedEnd),
      makeRequest('pending', 'PENDING', pendingDate, pendingDate),
      makeRequest('rejected', 'REJECTED', rejectedDate, rejectedDate),
    ]);
    openRequestModal(fixture);

    loadHolidays(new Date().getUTCFullYear());
    fixture.detectChanges();

    const approvedCell = fixture.nativeElement.querySelector(
      `button[data-date="${approvedEnd}"]`,
    ) as HTMLButtonElement;
    const pendingCell = fixture.nativeElement.querySelector(
      `button[data-date="${pendingDate}"]`,
    ) as HTMLButtonElement;
    const weekendCell = fixture.nativeElement.querySelector(
      `button[data-date="${addDays(approvedStart, 5)}"]`,
    ) as HTMLButtonElement;
    const rejectedCell = fixture.nativeElement.querySelector(
      `button[data-date="${rejectedDate}"]`,
    ) as HTMLButtonElement;
    const approvedFill = approvedCell.querySelector('span.absolute.inset-y-0') as HTMLSpanElement;
    const pendingFill = pendingCell.querySelector('span.absolute.inset-y-0') as HTMLSpanElement;

    expect(approvedFill.classList.contains('bg-emerald-100')).toBe(true);
    expect(approvedCell.title).toContain('Approved leave');
    expect(approvedCell.disabled).toBe(true);
    expect(approvedCell.classList.contains('cursor-not-allowed')).toBe(true);
    expect(pendingFill.classList.contains('bg-amber-100')).toBe(true);
    expect(pendingCell.title).toContain('Pending leave request');
    expect(pendingCell.disabled).toBe(true);
    expect(weekendCell.classList.contains('bg-slate-200/80')).toBe(true);
    expect(rejectedCell.querySelector('span.absolute.inset-y-0')).toBeNull();
    expect(rejectedCell.disabled).toBe(false);

    const firstRangeFill = fixture.nativeElement.querySelector(
      `button[data-date="${approvedStart}"] span.absolute.inset-y-0`,
    ) as HTMLSpanElement;
    expect(firstRangeFill.style.right).toBe('-0.25rem');
    expect(firstRangeFill.classList.contains('rounded-l-xl')).toBe(true);
    expect(firstRangeFill.classList.contains('rounded-r-xl')).toBe(false);
    expect(approvedFill.style.left).toBe('-0.25rem');
    expect(approvedFill.classList.contains('rounded-l-xl')).toBe(false);
    expect(approvedFill.classList.contains('rounded-r-xl')).toBe(true);
  });

  it('paints existing morning and afternoon leave on the correct half of each date', () => {
    const startDate = firstMondayOfCurrentMonth();
    const endDate = addDays(startDate, 2);
    const request = makeRequest('half-days', 'APPROVED', startDate, endDate);
    request.startAfternoon = true;
    request.endMorning = true;
    request.workingDays = 2;
    const fixture = createPage([request]);
    selectView(fixture, 'Requests');
    openRequestModal(fixture);

    loadHolidays(new Date().getUTCFullYear());
    fixture.detectChanges();

    const startFill = fixture.nativeElement.querySelector(
      `button[data-date="${startDate}"] span.absolute.inset-y-0`,
    ) as HTMLSpanElement;
    const middleFill = fixture.nativeElement.querySelector(
      `button[data-date="${addDays(startDate, 1)}"] span.absolute.inset-y-0`,
    ) as HTMLSpanElement;
    const endFill = fixture.nativeElement.querySelector(
      `button[data-date="${endDate}"] span.absolute.inset-y-0`,
    ) as HTMLSpanElement;

    expect(startFill.style.left).toBe('50%');
    expect(startFill.style.right).toBe('-0.25rem');
    expect(middleFill.style.left).toBe('-0.25rem');
    expect(middleFill.style.right).toBe('-0.25rem');
    expect(endFill.style.left).toBe('-0.25rem');
    expect(endFill.style.right).toBe('50%');
    expect(fixture.nativeElement.textContent).toContain('2 working days');
  });

  it('lets a user request the morning when an existing leave covers the afternoon', () => {
    const date = firstMondayOfCurrentMonth();
    const existingRequest = makeRequest('existing-afternoon', 'APPROVED', date, date);
    existingRequest.startAfternoon = true;
    existingRequest.workingDays = 0.5;
    const fixture = createPage([existingRequest]);
    selectView(fixture, 'Requests');
    openRequestModal(fixture);

    loadHolidays(new Date().getUTCFullYear());
    fixture.detectChanges();

    const dateCell = fixture.nativeElement.querySelector(
      `button[data-date="${date}"]`,
    ) as HTMLButtonElement;
    expect(dateCell.disabled).toBe(false);
    clickDate(fixture, date);

    const dateFills = dateCell.querySelectorAll('span.absolute.inset-y-0');
    expect(dateFills.length).toBe(2);
    expect(dateCell.querySelector('span.bg-emerald-100')).not.toBeNull();
    expect(dateCell.querySelector('span.bg-violet-700')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('button[data-half-day="single-morning"]').disabled,
    ).toBe(false);
    expect(
      fixture.nativeElement.querySelector('button[data-half-day="single-afternoon"]').disabled,
    ).toBe(true);
    expect(
      fixture.nativeElement.querySelector('button[data-half-day="single-full"]').disabled,
    ).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('0.5 working day');

    submitButton(fixture).click();
    fixture.detectChanges();
    const request = httpTestingController.expectOne(leaveEndpoint);
    expect(request.request.body).toEqual({
      type: 'VACATION',
      startDate: date,
      endDate: date,
      startAfternoon: false,
      endMorning: true,
    });
    request.flush({ id: 'request-id' });
    flushRefresh(fixture);
  });

  it('lets a user request the afternoon when an existing leave covers the morning', () => {
    const date = firstMondayOfCurrentMonth();
    const existingRequest = makeRequest('existing-morning', 'PENDING', date, date);
    existingRequest.endMorning = true;
    existingRequest.workingDays = 0.5;
    const fixture = createPage([existingRequest]);
    selectView(fixture, 'Requests');
    openRequestModal(fixture);

    loadHolidays(new Date().getUTCFullYear());
    fixture.detectChanges();
    clickDate(fixture, date);

    expect(
      fixture.nativeElement.querySelector('button[data-half-day="single-afternoon"]').disabled,
    ).toBe(false);
    expect(
      fixture.nativeElement.querySelector('button[data-half-day="single-morning"]').disabled,
    ).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('0.5 working day');

    submitButton(fixture).click();
    fixture.detectChanges();
    const request = httpTestingController.expectOne(leaveEndpoint);
    expect(request.request.body).toEqual({
      type: 'VACATION',
      startDate: date,
      endDate: date,
      startAfternoon: true,
      endMorning: false,
    });
    request.flush({ id: 'request-id' });
    flushRefresh(fixture);
  });

  it('rejects a range crossing occupied dates and preserves the current selection', () => {
    const startDate = firstMondayOfCurrentMonth();
    const occupiedDate = addDays(startDate, 1);
    const endDate = addDays(startDate, 2);
    const fixture = createPage([makeRequest('occupied', 'APPROVED', occupiedDate, occupiedDate)]);
    openRequestModal(fixture);

    loadHolidays(new Date().getUTCFullYear());
    fixture.detectChanges();

    clickDate(fixture, startDate);
    clickDate(fixture, endDate);

    const startCell = fixture.nativeElement.querySelector(
      `button[data-date="${startDate}"]`,
    ) as HTMLButtonElement;
    const occupiedCell = fixture.nativeElement.querySelector(
      `button[data-date="${occupiedDate}"]`,
    ) as HTMLButtonElement;
    const endCell = fixture.nativeElement.querySelector(
      `button[data-date="${endDate}"]`,
    ) as HTMLButtonElement;

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'overlaps existing leave',
    );
    expect(startCell.getAttribute('aria-pressed')).toBe('true');
    expect(endCell.getAttribute('aria-pressed')).toBe('false');
    expect(occupiedCell.disabled).toBe(true);
  });

  it('rejects a range crossing occupied dates across a month boundary', () => {
    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const currentMonth = now.getUTCMonth();
    const previousMonth = new Date(Date.UTC(currentYear, currentMonth - 1, 1));
    const previousYear = previousMonth.getUTCFullYear();
    const previousMonthNumber = String(previousMonth.getUTCMonth() + 1).padStart(2, '0');
    const previousMonthLastDay = new Date(
      Date.UTC(previousYear, previousMonth.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const startDate = `${previousYear}-${previousMonthNumber}-${String(
      previousMonthLastDay - 1,
    ).padStart(2, '0')}`;
    const occupiedDate = `${previousYear}-${previousMonthNumber}-${previousMonthLastDay}`;
    const endDate = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`;
    const fixture = createPage([
      makeRequest('occupied-before-month', 'APPROVED', occupiedDate, occupiedDate),
    ]);
    openRequestModal(fixture);

    loadHolidays(currentYear);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[aria-label="Previous month"]').click();
    fixture.detectChanges();
    if (previousYear !== currentYear) {
      loadHolidays(previousYear);
      fixture.detectChanges();
    }

    clickDate(fixture, startDate);
    fixture.nativeElement.querySelector('button[aria-label="Next month"]').click();
    fixture.detectChanges();
    clickDate(fixture, endDate);

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'overlaps existing leave',
    );
    expect(
      (
        fixture.nativeElement.querySelector(`button[data-date="${endDate}"]`) as HTMLButtonElement
      ).getAttribute('aria-pressed'),
    ).toBe('false');

    fixture.nativeElement.querySelector('button[aria-label="Previous month"]').click();
    fixture.detectChanges();
    expect(
      (
        fixture.nativeElement.querySelector(`button[data-date="${startDate}"]`) as HTMLButtonElement
      ).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('previews and submits both half-day boundaries for a date range', () => {
    const fixture = createPage();
    openRequestModal(fixture);

    const year = new Date().getUTCFullYear();
    loadHolidays(year);
    fixture.detectChanges();

    const startDate = firstMondayOfCurrentMonth();
    const endDate = addDays(startDate, 2);
    clickDate(fixture, startDate);
    clickDate(fixture, endDate);
    clickHalfDay(fixture, 'start-afternoon');
    clickHalfDay(fixture, 'end-morning');

    const startFill = fixture.nativeElement.querySelector(
      `button[data-date="${startDate}"] span.absolute.inset-y-0`,
    ) as HTMLSpanElement;
    const endFill = fixture.nativeElement.querySelector(
      `button[data-date="${endDate}"] span.absolute.inset-y-0`,
    ) as HTMLSpanElement;
    expect(startFill.style.left).toBe('50%');
    expect(endFill.style.right).toBe('50%');

    const summary = fixture.nativeElement.querySelector(
      '.border-violet-100.bg-violet-50',
    ) as HTMLElement;
    expect(summary.textContent).toContain('2');
    expect(summary.textContent).toContain('18 of 20 days');
    expect(submitButton(fixture).disabled).toBe(false);

    submitButton(fixture).click();
    fixture.detectChanges();

    const request = httpTestingController.expectOne(leaveEndpoint);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      type: 'VACATION',
      startDate,
      endDate,
      startAfternoon: true,
      endMorning: true,
    });
    request.flush({ id: 'request-id' });
    flushRefresh(fixture);
  });

  it('supports a single-day morning or afternoon request', () => {
    const fixture = createPage();
    openRequestModal(fixture);

    const year = new Date().getUTCFullYear();
    loadHolidays(year);
    fixture.detectChanges();

    const date = firstMondayOfCurrentMonth();
    clickDate(fixture, date);
    clickHalfDay(fixture, 'single-afternoon');
    const afternoonFill = fixture.nativeElement.querySelector(
      `button[data-date="${date}"] span.absolute.inset-y-0`,
    ) as HTMLSpanElement;
    expect(afternoonFill.style.left).toBe('50%');

    const summary = fixture.nativeElement.querySelector(
      '.border-violet-100.bg-violet-50',
    ) as HTMLElement;
    expect(summary.textContent).toContain('0.5');
    expect(summary.textContent).toContain('working day');
    expect(summary.textContent).toContain('19.5 of 20 days');

    clickHalfDay(fixture, 'single-morning');
    const morningFill = fixture.nativeElement.querySelector(
      `button[data-date="${date}"] span.absolute.inset-y-0`,
    ) as HTMLSpanElement;
    expect(morningFill.style.right).toBe('50%');
    submitButton(fixture).click();
    fixture.detectChanges();

    const request = httpTestingController.expectOne(leaveEndpoint);
    expect(request.request.body).toEqual({
      type: 'VACATION',
      startDate: date,
      endDate: date,
      startAfternoon: false,
      endMorning: true,
    });
    request.flush({ id: 'request-id' });
    flushRefresh(fixture);
  });

  it('loads public holidays for a year reached through calendar navigation', () => {
    const fixture = createPage();
    openRequestModal(fixture);

    const currentYear = new Date().getUTCFullYear();
    loadHolidays(currentYear);
    fixture.detectChanges();

    const now = new Date();
    const targetMonthOffset = 11 - now.getUTCMonth();
    for (let offset = 0; offset < targetMonthOffset; offset += 1) {
      const nextMonthButton = fixture.nativeElement.querySelector(
        'button[aria-label="Next month"]',
      ) as HTMLButtonElement;
      nextMonthButton.click();
      fixture.detectChanges();
    }

    const startDate = `${currentYear}-12-30`;
    clickDate(fixture, startDate);
    const nextMonthButton = fixture.nativeElement.querySelector(
      'button[aria-label="Next month"]',
    ) as HTMLButtonElement;
    nextMonthButton.click();
    fixture.detectChanges();
    loadHolidays(currentYear + 1);
    fixture.detectChanges();

    clickDate(fixture, `${currentYear + 1}-01-02`);
    expect(submitButton(fixture).disabled).toBe(false);
  });

  it('submits a selected backup reviewer with a calendar leave request', () => {
    const fixture = createPage();
    openRequestModal(fixture, [{ id: 'backup-leader-id', fullName: 'Backup Leader' }]);

    const year = new Date().getUTCFullYear();
    loadHolidays(year);
    fixture.detectChanges();

    const date = firstMondayOfCurrentMonth();
    clickDate(fixture, date);
    const backupReviewer = fixture.nativeElement.querySelector(
      '#backupTeamLeaderId',
    ) as HTMLSelectElement;
    backupReviewer.value = 'backup-leader-id';
    backupReviewer.dispatchEvent(new Event('input', { bubbles: true }));
    backupReviewer.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    submitButton.click();
    fixture.detectChanges();
    const createRequest = httpTestingController.expectOne(leaveEndpoint);
    expect(createRequest.request.body).toEqual({
      type: 'VACATION',
      startDate: date,
      endDate: date,
      startAfternoon: false,
      endMorning: false,
      backupTeamLeaderId: 'backup-leader-id',
    });
    createRequest.flush({});
    flushRefresh(fixture);
  });

  it('shows who decided a request in the employee history', () => {
    const fixture = createPage([
      {
        id: 'request-id',
        userId: 'employee-id',
        type: 'VACATION',
        startDate: '2026-12-14T00:00:00.000Z',
        endDate: '2026-12-14T00:00:00.000Z',
        startAfternoon: false,
        endMorning: false,
        workingDays: 1,
        reason: null,
        reviewerComment: 'Approved',
        reviewer: { id: 'leader-id', fullName: 'Avery Leader' },
        status: 'APPROVED',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
      },
    ]);

    selectView(fixture, 'Requests');
    expect(fixture.nativeElement.textContent).toContain('Decision by: Avery Leader');
    expect(fixture.nativeElement.textContent).toContain('Reviewer: Approved');
  });
});
