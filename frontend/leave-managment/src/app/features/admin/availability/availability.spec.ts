import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { User, UserAvailability } from '../../../core/models/models';
import { AdminAvailability } from './availability';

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
    fixture.detectChanges();
    todayButton.click();
    fixture.detectChanges();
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

  it('shows an empty state when no employees match the active filters', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();
    httpTestingController
      .expectOne((request) => request.url === `${endpoint}/availability`)
      .flush([]);
    httpTestingController.expectOne(endpoint).flush([activeTeamLeader]);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[aria-label="No matching employees"]').textContent,
    ).toContain('No employees match these filters');
  });
});
