import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { User, UserAvailability } from '../../../core/models/models';
import { AdminAvailability } from './availability';

const holidaysEndpoint = `${environment.apiUrl}/holidays`;
const leaveRequestsEndpoint = `${environment.apiUrl}/leave-requests`;

function monthBounds(date: Date): { startDate: string; endDate: string } {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const lastDay = new Date(year, date.getMonth() + 1, 0).getDate();
  return {
    startDate: `${year}-${month}-01`,
    endDate: `${year}-${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

function summaryValues(summary: HTMLElement): string[] {
  return Array.from(summary.querySelectorAll('article')).map(
    (card) => card.querySelectorAll('p').item(1)?.textContent?.trim() ?? '',
  );
}

function flushInitialPageRequests(
  controller: HttpTestingController,
  holidays: unknown[] = [],
  pendingRequests = 0,
): void {
  controller.expectOne(`${holidaysEndpoint}?year=${new Date().getFullYear()}`).flush(holidays);
  controller.expectOne(`${leaveRequestsEndpoint}/pending-count`).flush(pendingRequests);
}

function flushTodayAvailabilityCall(
  controller: HttpTestingController,
  endpoint: string,
  availability: UserAvailability[] = [],
): void {
  expectTodayAvailabilityRequest(controller, endpoint).flush(availability);
}

function expectTodayAvailabilityRequest(controller: HttpTestingController, endpoint: string) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  return controller.expectOne(
    (request) =>
      request.url === `${endpoint}/availability` &&
      request.params.get('startDate') === today &&
      request.params.get('endDate') === today,
  );
}

function flushHolidayYear(controller: HttpTestingController, year: number): void {
  controller.expectOne(`${holidaysEndpoint}?year=${year}`).flush([]);
}

function makeAvailability(
  id: string,
  fullName: string,
  presenceStatus: 'PRESENT' | 'ABSENT',
): UserAvailability {
  const isAbsent = presenceStatus === 'ABSENT';
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  return {
    id,
    email: `${fullName.toLowerCase().replaceAll(' ', '.')}@example.com`,
    fullName,
    role: isAbsent ? 'EMPLOYEE' : 'TEAM_LEADER',
    teamLeaderId: isAbsent ? 'leader-id' : null,
    teamLeader: isAbsent ? { id: 'leader-id', fullName: 'Avery Leader' } : null,
    annualVacationAllowance: 20,
    isActive: true,
    mustChangePassword: false,
    leaveRequests: isAbsent
      ? [
          {
            id: 'leave-id',
            type: 'VACATION',
            startDate: `${year}-${month}-10T00:00:00.000Z`,
            endDate: `${year}-${month}-14T00:00:00.000Z`,
            startAfternoon: false,
            endMorning: false,
            workingDays: 3,
            reason: null,
            status: 'APPROVED',
          },
        ]
      : [],
    presenceStatus,
  };
}

describe('AdminAvailability', () => {
  let httpTestingController: HttpTestingController;
  const endpoint = `${environment.apiUrl}/users`;
  const activeTeamLeader: User = {
    id: 'leader-id',
    email: 'avery@example.com',
    fullName: 'Avery Leader',
    role: 'TEAM_LEADER',
    teamLeaderId: null,
    annualVacationAllowance: 20,
    isActive: true,
    mustChangePassword: false,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminAvailability],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('scrolls to the current week on initial load and when Today is clicked', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T10:00:00.000Z'));
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const dateValue = this.getAttribute('data-calendar-date');
      if (dateValue) {
        const day = Number(dateValue.slice(-2));
        return new DOMRect(250 + (day - 1) * 44, 0, 44, 40);
      }
      if (this.getAttribute('role') === 'columnheader' && this.textContent?.trim() === 'Employee') {
        return new DOMRect(0, 0, 250, 40);
      }
      return new DOMRect(0, 0, 300, 40);
    });

    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    flushInitialPageRequests(httpTestingController);
    flushTodayAvailabilityCall(httpTestingController, endpoint);
    httpTestingController
      .expectOne(
        (request) =>
          request.url === `${endpoint}/availability` &&
          request.params.get('startDate') === '2026-12-01',
      )
      .flush([makeAvailability('present-id', 'Jordan Present', 'PRESENT')]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();
    await fixture.whenStable();

    const getViewport = (): HTMLDivElement =>
      fixture.nativeElement.querySelector(
        '[aria-label="Company availability calendar"] .overflow-x-auto',
      ) as HTMLDivElement;
    expect(getViewport().scrollLeft).toBe(572);

    getViewport().scrollLeft = 0;
    const todayButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Today') as HTMLButtonElement;
    todayButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(getViewport().scrollLeft).toBe(572);

    getViewport().scrollLeft = 0;
    const absentFilter = Array.from(
      fixture.nativeElement.querySelectorAll(
        '[role="group"] button',
      ) as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Absent') as HTMLButtonElement;
    absentFilter.click();
    fixture.detectChanges();
    httpTestingController
      .expectOne(
        (request) =>
          request.url === `${endpoint}/availability` && request.params.get('status') === 'ABSENT',
      )
      .flush([makeAvailability('absent-id', 'Morgan Absent', 'ABSENT')]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(getViewport().scrollLeft).toBe(572);

    getViewport().scrollLeft = 0;
    const teamLeader = fixture.nativeElement.querySelector(
      '#availability-team-leader',
    ) as HTMLSelectElement;
    teamLeader.value = activeTeamLeader.id;
    teamLeader.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    httpTestingController
      .expectOne(
        (request) =>
          request.url === `${endpoint}/availability` &&
          request.params.get('status') === 'ABSENT' &&
          request.params.get('teamLeaderId') === activeTeamLeader.id,
      )
      .flush([makeAvailability('absent-id', 'Morgan Absent', 'ABSENT')]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(getViewport().scrollLeft).toBe(572);
  });

  it('fetches exact month bounds and re-fetches when month and API filters change', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();

    const currentMonth = monthBounds(new Date());
    const initialRequest = httpTestingController.expectOne(
      (request) =>
        request.url === `${endpoint}/availability` &&
        request.params.get('startDate') === currentMonth.startDate,
    );
    expect(initialRequest.request.params.get('startDate')).toBe(currentMonth.startDate);
    expect(initialRequest.request.params.get('endDate')).toBe(currentMonth.endDate);
    expect(initialRequest.request.params.has('status')).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[aria-label="Loading company availability"]'),
    ).not.toBeNull();

    flushInitialPageRequests(httpTestingController);
    flushTodayAvailabilityCall(httpTestingController, endpoint);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    initialRequest.flush([
      makeAvailability('present-id', 'Jordan Present', 'PRESENT'),
      makeAvailability('absent-id', 'Morgan Absent', 'ABSENT'),
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Company Availability');
    expect(
      fixture.nativeElement.querySelector('[aria-label="Availability summary"]').textContent,
    ).toContain('2');
    expect(
      summaryValues(fixture.nativeElement.querySelector('[aria-label="Availability summary"]')),
    ).toEqual(['2', '1', '1']);
    expect(fixture.nativeElement.textContent).toContain('Week');

    fixture.nativeElement.querySelector('[aria-label="Previous month"]').click();
    fixture.detectChanges();
    const previousMonth = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
    const previousBounds = monthBounds(previousMonth);
    const monthRequest = httpTestingController.expectOne(
      (request) => request.url === `${endpoint}/availability`,
    );
    expect(monthRequest.request.params.get('startDate')).toBe(previousBounds.startDate);
    expect(monthRequest.request.params.get('endDate')).toBe(previousBounds.endDate);
    if (
      Number(previousBounds.startDate.slice(0, 4)) !== Number(currentMonth.startDate.slice(0, 4))
    ) {
      flushHolidayYear(httpTestingController, Number(previousBounds.startDate.slice(0, 4)));
      flushHolidayYear(httpTestingController, Number(currentMonth.startDate.slice(0, 4)));
    }
    monthRequest.flush([]);
    fixture.detectChanges();
    expect(
      summaryValues(fixture.nativeElement.querySelector('[aria-label="Availability summary"]')),
    ).toEqual(['0', '0', '0']);

    const nextButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.getAttribute('aria-label') === 'Next month') as HTMLButtonElement;
    nextButton.click();
    fixture.detectChanges();
    const nextMonthRequest = httpTestingController.expectOne(
      (request) => request.url === `${endpoint}/availability`,
    );
    expect(nextMonthRequest.request.params.get('startDate')).toBe(currentMonth.startDate);
    expect(nextMonthRequest.request.params.get('endDate')).toBe(currentMonth.endDate);
    if (
      Number(currentMonth.startDate.slice(0, 4)) !== Number(previousBounds.startDate.slice(0, 4))
    ) {
      flushHolidayYear(httpTestingController, Number(currentMonth.startDate.slice(0, 4)));
    }
    nextMonthRequest.flush([]);
    fixture.detectChanges();

    const todayButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Today') as HTMLButtonElement;
    fixture.nativeElement.querySelector('[aria-label="Previous month"]').click();
    fixture.detectChanges();
    httpTestingController
      .expectOne((request) => request.url === `${endpoint}/availability`)
      .flush([]);
    if (
      Number(previousBounds.startDate.slice(0, 4)) !== Number(currentMonth.startDate.slice(0, 4))
    ) {
      flushHolidayYear(httpTestingController, Number(previousBounds.startDate.slice(0, 4)));
      flushHolidayYear(httpTestingController, Number(currentMonth.startDate.slice(0, 4)));
    }
    fixture.detectChanges();
    todayButton.click();
    fixture.detectChanges();
    if (
      Number(previousBounds.startDate.slice(0, 4)) !== Number(currentMonth.startDate.slice(0, 4))
    ) {
      flushHolidayYear(httpTestingController, Number(currentMonth.startDate.slice(0, 4)));
    }
    const todayRequest = httpTestingController.expectOne(
      (request) => request.url === `${endpoint}/availability`,
    );
    expect(todayRequest.request.params.get('startDate')).toBe(currentMonth.startDate);
    expect(todayRequest.request.params.get('endDate')).toBe(currentMonth.endDate);
    todayRequest.flush([]);
    fixture.detectChanges();

    const absentFilter = Array.from(
      fixture.nativeElement.querySelectorAll(
        '[role="group"] button',
      ) as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Absent')) as HTMLButtonElement;
    absentFilter.click();
    fixture.detectChanges();
    const statusRequest = httpTestingController.expectOne(
      (request) =>
        request.url === `${endpoint}/availability` &&
        request.params.get('startDate') === currentMonth.startDate,
    );
    expect(statusRequest.request.params.get('status')).toBe('ABSENT');
    statusRequest.flush([]);
    fixture.detectChanges();

    const teamLeader = fixture.nativeElement.querySelector(
      '#availability-team-leader',
    ) as HTMLSelectElement;
    teamLeader.value = activeTeamLeader.id;
    teamLeader.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    const teamRequest = httpTestingController.expectOne(
      (request) =>
        request.url === `${endpoint}/availability` &&
        request.params.get('startDate') === currentMonth.startDate,
    );
    expect(teamRequest.request.params.get('teamLeaderId')).toBe(activeTeamLeader.id);
    expect(teamRequest.request.params.get('status')).toBe('ABSENT');
    teamRequest.flush([]);

    fixture.detectChanges();
    const resetButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Reset Filters')) as HTMLButtonElement;
    resetButton.click();
    fixture.detectChanges();
    const resetRequest = httpTestingController.expectOne(
      (request) =>
        request.url === `${endpoint}/availability` &&
        request.params.get('startDate') === currentMonth.startDate,
    );
    expect(resetRequest.request.params.get('startDate')).toBe(currentMonth.startDate);
    expect(resetRequest.request.params.get('endDate')).toBe(currentMonth.endDate);
    expect(resetRequest.request.params.has('status')).toBe(false);
    expect(resetRequest.request.params.has('teamLeaderId')).toBe(false);
    resetRequest.flush([]);
  });

  it('renders the monthly calendar and updates KPI totals from employee search', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    const now = new Date();
    const holidayDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    flushInitialPageRequests(httpTestingController, [
      {
        date: holidayDate,
        localName: 'Holiday local name',
        name: 'Public Holiday',
      },
    ]);
    flushTodayAvailabilityCall(httpTestingController, endpoint);
    httpTestingController
      .expectOne((request) => request.url === `${endpoint}/availability`)
      .flush([
        makeAvailability('present-id', 'Jordan Present', 'PRESENT'),
        makeAvailability('absent-id', 'Morgan Absent', 'ABSENT'),
      ]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    const dayHeaders = fixture.nativeElement.querySelectorAll(
      '[role="columnheader"][aria-label]',
    ) as NodeListOf<HTMLElement>;
    expect(dayHeaders.length).toBe(
      new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate(),
    );
    const vacationBar = fixture.nativeElement.querySelector(
      '[aria-label^="Vacation,"]',
    ) as HTMLElement | null;
    expect(vacationBar).not.toBeNull();
    expect(vacationBar?.style.gridColumn).toBe('11 / span 5');
    const monthShort = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(now);
    expect(vacationBar?.getAttribute('aria-label')).toContain(
      `${monthShort} 10 – ${monthShort} 14, ${now.getFullYear()}`,
    );
    expect(vacationBar?.getAttribute('aria-label')).toContain('3 working days');
    expect(
      fixture.nativeElement.querySelector('[aria-label="Calendar legend"]').textContent,
    ).toContain('Weekend');
    expect(
      fixture.nativeElement.querySelector('[aria-label="Calendar legend"]').textContent,
    ).toContain('Public Holiday');

    const holidayHeader = fixture.nativeElement.querySelector(
      `[role="columnheader"][aria-label*="${holidayDate}"]`,
    ) as HTMLElement;
    expect(holidayHeader.classList.contains('bg-amber-100')).toBe(true);
    expect(holidayHeader.getAttribute('title')).toBe('Public Holiday · Holiday local name');
    const holidayCells = fixture.nativeElement.querySelectorAll(
      `[role="cell"][aria-label$="${holidayDate}"]`,
    ) as NodeListOf<HTMLElement>;
    expect(holidayCells.length).toBe(2);
    expect(
      Array.from(holidayCells).every((cell) => cell.classList.contains('bg-amber-100/80')),
    ).toBe(true);

    const todayHeader = fixture.nativeElement.querySelector(
      `[aria-label$="${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}"]`,
    ) as HTMLElement;
    expect(todayHeader.classList.contains('bg-indigo-600')).toBe(true);
    const todayCell = fixture.nativeElement.querySelector(
      `[role="cell"][aria-label$="${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}"]`,
    ) as HTMLElement;
    expect(todayCell.classList.contains('bg-indigo-100/80')).toBe(true);

    const search = fixture.nativeElement.querySelector('#availability-search') as HTMLInputElement;
    search.value = 'morgan';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('[aria-label="Availability summary"]');
    expect(summaryValues(summary)).toEqual(['1', '0', '1']);
    expect(fixture.nativeElement.textContent).toContain('Morgan Absent');
    expect(fixture.nativeElement.textContent).not.toContain('Jordan Present');
    httpTestingController.expectNone((request) => request.url === `${endpoint}/availability`);
  });

  it('shows today-specific counts and applies employee search to the daily overview', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T10:00:00.000Z'));
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    flushInitialPageRequests(httpTestingController, [], 3);

    const todayRequest = expectTodayAvailabilityRequest(httpTestingController, endpoint);
    expect(todayRequest.request.params.get('startDate')).toBe(
      todayRequest.request.params.get('endDate'),
    );
    expect(todayRequest.request.params.has('status')).toBe(false);
    expect(todayRequest.request.params.has('teamLeaderId')).toBe(false);
    todayRequest.flush([
      makeAvailability('present-id', 'Jordan Present', 'PRESENT'),
      makeAvailability('absent-id', 'Morgan Absent', 'ABSENT'),
      {
        ...makeAvailability('admin-id', 'Company Admin', 'PRESENT'),
        role: 'ADMINISTRATOR',
      },
    ]);
    httpTestingController
      .expectOne(
        (request) =>
          request.url === `${endpoint}/availability` &&
          request.params.get('startDate') !== request.params.get('endDate'),
      )
      .flush([]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    const overview = fixture.nativeElement.querySelector(
      '[aria-label="Today\'s availability overview"]',
    ) as HTMLElement;
    const overviewValues = (): string[] =>
      Array.from(overview.querySelectorAll('article')).map(
        (card) => card.querySelector('p.mt-2')?.textContent?.trim() ?? '',
      );
    expect(overviewValues()).toEqual(['2', '1', '1', '3']);

    const search = fixture.nativeElement.querySelector('#availability-search') as HTMLInputElement;
    search.value = 'morgan';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(overviewValues()).toEqual(['2', '1', '1', '3']);
    expect(
      fixture.nativeElement
        .querySelector('[aria-label="Employee availability today"]')
        .getAttribute('aria-valuenow'),
    ).toBe('50');
    httpTestingController.expectNone((request) => request.url === `${endpoint}/availability`);
  });

  it('does not count approved leave as an absence on a non-working day', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T10:00:00.000Z'));
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    flushInitialPageRequests(httpTestingController);

    expectTodayAvailabilityRequest(httpTestingController, endpoint).flush([
      makeAvailability('absent-id', 'Morgan Absent', 'ABSENT'),
    ]);
    httpTestingController
      .expectOne(
        (request) =>
          request.url === `${endpoint}/availability` &&
          request.params.get('startDate') !== request.params.get('endDate'),
      )
      .flush([]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    const overview = fixture.nativeElement.querySelector(
      '[aria-label="Today\'s availability overview"]',
    ) as HTMLElement;
    const values = Array.from(overview.querySelectorAll('article')).map(
      (card) => card.querySelector('p.mt-2')?.textContent?.trim() ?? '',
    );
    expect(values).toEqual(['1', '1', '0', '0']);
    expect(
      fixture.nativeElement
        .querySelector('[aria-label="Employee availability today"]')
        .getAttribute('aria-valuenow'),
    ).toBe('100');
  });

  it('keeps the daily overview on today when navigating to a different calendar year', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T10:00:00.000Z'));
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    flushInitialPageRequests(httpTestingController);
    flushTodayAvailabilityCall(httpTestingController, endpoint, [
      makeAvailability('present-id', 'Jordan Present', 'PRESENT'),
    ]);
    httpTestingController
      .expectOne(
        (request) =>
          request.url === `${endpoint}/availability` &&
          request.params.get('startDate') === '2026-01-01',
      )
      .flush([]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('[aria-label="Previous month"]').click();
    fixture.detectChanges();
    flushHolidayYear(httpTestingController, 2025);
    flushHolidayYear(httpTestingController, 2026);
    httpTestingController
      .expectOne(
        (request) =>
          request.url === `${endpoint}/availability` &&
          request.params.get('startDate') === '2025-12-01',
      )
      .flush([]);
    fixture.detectChanges();

    const overview = fixture.nativeElement.querySelector(
      '[aria-label="Today\'s availability overview"]',
    ) as HTMLElement;
    expect(overview.textContent).toContain('January 15, 2026');
    expect(overview.querySelectorAll('article')[0].textContent).toContain('1');
    expect(overview.querySelectorAll('article')[1].textContent).toContain('1');
    expect(overview.querySelectorAll('article')[2].textContent).toContain('0');
    expect(
      fixture.nativeElement
        .querySelector('[aria-label="Employee availability today"]')
        .getAttribute('aria-valuenow'),
    ).toBe('100');
    httpTestingController.expectNone(
      (request) =>
        request.url === `${endpoint}/availability` &&
        request.params.get('startDate') === '2026-01-15',
    );
  });

  it('renders half-day leave endpoints and labels the fractional working-day total', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    flushInitialPageRequests(httpTestingController);
    flushTodayAvailabilityCall(httpTestingController, endpoint);
    const person = makeAvailability('half-day-id', 'Morgan Halfday', 'ABSENT');
    const leave = person.leaveRequests.at(0);
    if (!leave) {
      throw new Error('Expected the availability fixture to include a leave request');
    }
    leave.startAfternoon = true;
    leave.endMorning = true;
    leave.workingDays = 2;

    httpTestingController
      .expectOne((request) => request.url === `${endpoint}/availability`)
      .flush([person]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    const vacationBar = fixture.nativeElement.querySelector(
      '[aria-label^="Vacation,"]',
    ) as HTMLElement;
    const fill = vacationBar.querySelector(
      'span.absolute.inset-0.rounded-full.border',
    ) as HTMLSpanElement;
    expect(fill.style.maskImage).toContain('10.0000%');
    expect(fill.style.maskImage).toContain('90.0000%');
    expect(vacationBar.getAttribute('aria-label')).toContain('2 working days');
    expect(vacationBar.querySelector('[role="tooltip"]')?.textContent).toContain('2 working days');
  });

  it('shows an empty state when no employees match the active filters', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    flushInitialPageRequests(httpTestingController);
    flushTodayAvailabilityCall(httpTestingController, endpoint);
    httpTestingController
      .expectOne((request) => request.url === `${endpoint}/availability`)
      .flush([]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[aria-label="No matching employees"]').textContent,
    ).toContain('No employees match these filters');
    expect(
      fixture.nativeElement
        .querySelector('[aria-label="Employee availability today"]')
        .getAttribute('aria-valuenow'),
    ).toBe('0');
  });
});
