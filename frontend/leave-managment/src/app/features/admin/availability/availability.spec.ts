import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { User, UserAvailability } from '../../../core/models/models';
import { AdminAvailability } from './availability';

const holidaysEndpoint = `${environment.apiUrl}/holidays`;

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
    (card) => card.querySelector('p.mt-3')?.textContent?.trim() ?? '',
  );
}

function flushInitialHolidayCalls(
  controller: HttpTestingController,
  holidays: unknown[] = [],
): void {
  controller.expectOne(`${holidaysEndpoint}/settings`).flush({
    id: 'default',
    countryCode: 'DE',
    countryName: 'Germany',
    regionCode: null,
  });
  controller.expectOne(`${holidaysEndpoint}/regions?countryCode=DE`).flush([]);
  controller.expectOne(`${holidaysEndpoint}?year=${new Date().getFullYear()}`).flush(holidays);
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
  });

  it('fetches exact month bounds and re-fetches when month and API filters change', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();

    const currentMonth = monthBounds(new Date());
    const initialRequest = httpTestingController.expectOne(
      (request) => request.url === `${endpoint}/availability`,
    );
    expect(initialRequest.request.params.get('startDate')).toBe(currentMonth.startDate);
    expect(initialRequest.request.params.get('endDate')).toBe(currentMonth.endDate);
    expect(initialRequest.request.params.has('status')).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[aria-label="Loading company availability"]'),
    ).not.toBeNull();

    flushInitialHolidayCalls(httpTestingController);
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
    }
    monthRequest.flush([]);
    fixture.detectChanges();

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
      (request) => request.url === `${endpoint}/availability`,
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
      (request) => request.url === `${endpoint}/availability`,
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
      (request) => request.url === `${endpoint}/availability`,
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
    flushInitialHolidayCalls(httpTestingController, [
      {
        date: holidayDate,
        localName: 'Holiday local name',
        name: 'Public Holiday',
      },
    ]);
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

  it('renders half-day leave endpoints and labels the fractional working-day total', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    flushInitialHolidayCalls(httpTestingController);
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
    flushInitialHolidayCalls(httpTestingController);
    httpTestingController
      .expectOne((request) => request.url === `${endpoint}/availability`)
      .flush([]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[aria-label="No matching employees"]').textContent,
    ).toContain('No employees match these filters');
  });

  it('searches and saves the company country and region then refreshes holidays', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    flushInitialHolidayCalls(httpTestingController);
    httpTestingController
      .expectOne((request) => request.url === `${endpoint}/availability`)
      .flush([]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    const changeLocationButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Change Country & State'));
    changeLocationButton?.click();
    fixture.detectChanges();

    httpTestingController.expectOne(`${holidaysEndpoint}/countries`).flush([
      { countryCode: 'DE', name: 'Germany' },
      { countryCode: 'US', name: 'United States' },
    ]);
    httpTestingController
      .expectOne(`${holidaysEndpoint}/regions?countryCode=DE`)
      .flush([{ regionCode: 'DE-BY', name: 'Bavaria' }]);
    fixture.detectChanges();

    const countrySearch = fixture.nativeElement.querySelector(
      '#holiday-country-search',
    ) as HTMLInputElement;
    countrySearch.value = 'united';
    countrySearch.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const countrySelect = fixture.nativeElement.querySelector(
      '#holiday-country',
    ) as HTMLSelectElement;
    countrySelect.value = 'US';
    countrySelect.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    httpTestingController
      .expectOne(`${holidaysEndpoint}/regions?countryCode=US`)
      .flush([{ regionCode: 'US-CA', name: 'US-CA' }]);
    fixture.detectChanges();

    const regionSelect = fixture.nativeElement.querySelector(
      '#holiday-region',
    ) as HTMLSelectElement;
    regionSelect.value = 'US-CA';
    regionSelect.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    const saveButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Save location'));
    saveButton?.click();
    fixture.detectChanges();

    const updateRequest = httpTestingController.expectOne(`${holidaysEndpoint}/settings`);
    expect(updateRequest.request.method).toBe('PATCH');
    expect(updateRequest.request.body).toEqual({
      countryCode: 'US',
      countryName: 'United States',
      regionCode: 'US-CA',
    });
    updateRequest.flush({
      id: 'default',
      countryCode: 'US',
      countryName: 'United States',
      regionCode: 'US-CA',
    });
    fixture.detectChanges();

    httpTestingController
      .expectOne(`${holidaysEndpoint}/regions?countryCode=US`)
      .flush([{ regionCode: 'US-CA', name: 'US-CA' }]);
    httpTestingController
      .expectOne(`${holidaysEndpoint}?year=${new Date().getFullYear()}`)
      .flush([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Company holiday location updated.');
    expect(fixture.nativeElement.textContent).toContain('United States (US)');
  });
});
