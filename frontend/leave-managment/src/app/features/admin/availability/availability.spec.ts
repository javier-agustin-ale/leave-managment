import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { User, UserAvailability } from '../../../core/models/models';
import { AdminAvailability } from './availability';

function makeAvailability(
  id: string,
  fullName: string,
  presenceStatus: 'PRESENT' | 'ABSENT',
): UserAvailability {
  const isAbsent = presenceStatus === 'ABSENT';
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
            startDate: '2026-12-10',
            endDate: '2026-12-14',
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

  it('loads availability and automatically re-fetches when filters change', () => {
    const fixture = TestBed.createComponent(AdminAvailability);
    fixture.detectChanges();

    const initialRequest = httpTestingController.expectOne(
      (request) => request.url === `${endpoint}/availability`,
    );
    const defaultStartDate = initialRequest.request.params.get('startDate');
    const defaultEndDate = initialRequest.request.params.get('endDate');
    expect(defaultStartDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(defaultEndDate).toBe(defaultStartDate);
    expect(
      fixture.nativeElement.querySelector('[aria-label="Loading company availability"]'),
    ).not.toBeNull();

    const teamLeadersRequest = httpTestingController.expectOne(endpoint);
    expect(teamLeadersRequest.request.method).toBe('GET');
    teamLeadersRequest.flush([
      activeTeamLeader,
      {
        ...activeTeamLeader,
        id: 'inactive-leader-id',
        fullName: 'Inactive Leader',
        isActive: false,
      },
    ]);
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
      fixture.nativeElement.querySelector('[aria-label="Availability summary"]').textContent,
    ).toContain('1');
    expect(fixture.nativeElement.textContent).toContain('PRESENT');
    expect(fixture.nativeElement.textContent).toContain('ABSENT');
    expect(fixture.nativeElement.textContent).toContain('Avery Leader');
    expect(fixture.nativeElement.textContent).toContain('Vacation');
    expect(fixture.nativeElement.textContent).toContain('Dec 10, 2026');

    const startDate = fixture.nativeElement.querySelector(
      '#availability-start-date',
    ) as HTMLInputElement;
    startDate.value = '2026-12-01';
    startDate.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    const dateRequest = httpTestingController.expectOne(
      (request) => request.url === `${endpoint}/availability`,
    );
    expect(dateRequest.request.params.get('startDate')).toBe('2026-12-01');
    expect(dateRequest.request.params.get('endDate')).toBe(defaultEndDate);
    dateRequest.flush([makeAvailability('present-id', 'Jordan Present', 'PRESENT')]);

    const statusButtons = fixture.nativeElement.querySelectorAll(
      '[role="group"] button',
    ) as NodeListOf<HTMLButtonElement>;
    const absentFilter = Array.from(statusButtons).find((button) =>
      button.textContent?.includes('Absent'),
    ) as HTMLButtonElement;
    absentFilter.click();
    fixture.detectChanges();
    const statusRequest = httpTestingController.expectOne(
      (request) => request.url === `${endpoint}/availability`,
    );
    expect(statusRequest.request.params.get('status')).toBe('ABSENT');
    statusRequest.flush([makeAvailability('absent-id', 'Morgan Absent', 'ABSENT')]);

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
    expect(
      fixture.nativeElement.querySelector('[aria-label="No matching employees"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Inactive Leader');

    const allButtons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    const resetButton = Array.from(allButtons).find((button) =>
      button.textContent?.includes('Reset Filters'),
    ) as HTMLButtonElement;
    resetButton.click();
    fixture.detectChanges();
    const resetRequest = httpTestingController.expectOne(
      (request) => request.url === `${endpoint}/availability`,
    );
    expect(resetRequest.request.params.get('startDate')).toBe(defaultStartDate);
    expect(resetRequest.request.params.get('endDate')).toBe(defaultEndDate);
    expect(resetRequest.request.params.has('status')).toBe(false);
    expect(resetRequest.request.params.has('teamLeaderId')).toBe(false);
    resetRequest.flush([]);
  });

  it('shows an empty state when no active employees match', () => {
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
