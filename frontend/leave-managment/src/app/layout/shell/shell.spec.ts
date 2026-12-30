import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { User } from '../../core/models/models';
import { LeaveRequestsService } from '../../core/services/leave-requests.service';
import { environment } from '../../../environments/environment';
import { Shell } from './shell';

describe('Shell', () => {
  let fixture: ComponentFixture<Shell>;
  let httpTestingController: HttpTestingController;

  const createShell = (user: User): void => {
    TestBed.inject(AuthService).currentUser.set(user);
    fixture = TestBed.createComponent(Shell);
    fixture.detectChanges();
  };

  const employee: User = {
    id: 'employee-id',
    email: 'employee@example.com',
    fullName: 'Taylor Employee',
    role: 'EMPLOYEE',
    teamLeaderId: null,
    annualVacationAllowance: 20,
    mustChangePassword: false,
  };

  beforeEach(() => {
    TestBed.resetTestingModule();

    TestBed.configureTestingModule({
      imports: [Shell],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('shows only My Space for employees and displays their profile', () => {
    createShell(employee);

    const element = fixture.nativeElement as HTMLElement;
    const navigation = element.querySelector('nav')?.textContent ?? '';

    expect(navigation).toContain('Notification Preferences');
    expect(navigation).toContain('My Space');
    expect(navigation).not.toContain('Team Approvals');
    expect(navigation).not.toContain('Company Availability');
    expect(navigation).not.toContain('Company Analytics');
    expect(navigation).not.toContain('Manage Users');
    expect(navigation).not.toContain('Integrations');
    expect(element.textContent).toContain('Taylor Employee');
    expect(element.textContent).toContain('Employee');
  });

  it('shows team approvals only to team leaders', () => {
    createShell({ ...employee, role: 'TEAM_LEADER' });

    const request = httpTestingController.expectOne(
      `${environment.apiUrl}/leave-requests/team-pending`,
    );

    request.flush([{ id: 'request-1' }]);
    fixture.detectChanges();

    const navigation = fixture.nativeElement.querySelector('nav')?.textContent ?? '';

    expect(navigation).toContain('My Space');
    expect(navigation).toContain('Notification Preferences');
    expect(navigation).toContain('Team Approvals');

    expect(
      fixture.nativeElement.querySelector('[aria-label="1 pending team requests"]')?.textContent,
    ).toContain('1');

    expect(navigation).not.toContain('Company Availability');
    expect(navigation).not.toContain('Company Analytics');
    expect(navigation).not.toContain('Manage Users');
    expect(navigation).not.toContain('Integrations');
  });

  it('shows admin navigation only to administrators', () => {
    TestBed.inject(LeaveRequestsService).setTeamPendingRequestCount(3);

    createShell({ ...employee, role: 'ADMINISTRATOR' });

    const adminRequests = httpTestingController.expectOne(
      `${environment.apiUrl}/leave-requests/admin-pending`,
    );

    adminRequests.flush([{ id: 'request-1' }, { id: 'request-2' }]);

    const passwordResetRequests = httpTestingController.expectOne(
      `${environment.apiUrl}/password-resets/requests`,
    );

    passwordResetRequests.flush([{ id: 'reset-1' }, { id: 'reset-2' }, { id: 'reset-3' }]);

    fixture.detectChanges();

    const navigation = fixture.nativeElement.querySelector('nav')?.textContent ?? '';

    expect(navigation).not.toContain('My Space');
    expect(navigation).not.toContain('Team Approvals');
    expect(navigation).toContain('Notification Preferences');
    expect(navigation).toContain('Leader Approvals');
    expect(navigation).toContain('Company Availability');
    expect(navigation).toContain('Company Analytics');
    expect(navigation).toContain('Manage Users');
    expect(navigation).toContain('Integrations');
    expect(navigation).toContain('Integrations & Config');

    expect(
      fixture.nativeElement.querySelector('[aria-label="3 pending team requests"]'),
    ).toBeNull();

    expect(
      fixture.nativeElement.querySelector('[aria-label="2 pending leader requests"]')?.textContent,
    ).toContain('2');

    expect(
      fixture.nativeElement.querySelector('[aria-label="3 pending password reset requests"]')
        ?.textContent,
    ).toContain('3');
  });

  it('toggles the mobile navigation and signs the user out', () => {
    createShell(employee);

    const element = fixture.nativeElement as HTMLElement;

    const openButton = element.querySelector(
      'button[aria-label="Open navigation"]',
    ) as HTMLButtonElement;

    openButton.click();
    fixture.detectChanges();

    const closeButton = element.querySelector('header button[aria-label="Close navigation"]');

    expect(closeButton).toBeTruthy();
    expect(closeButton?.getAttribute('aria-expanded')).toBe('true');

    const router = TestBed.inject(Router);
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const signOutButton = Array.from(element.querySelectorAll('header button')).find(
      (button): button is HTMLButtonElement =>
        button instanceof HTMLButtonElement && button.textContent?.includes('Sign out') === true,
    );

    expect(signOutButton).toBeTruthy();

    signOutButton?.click();
    fixture.detectChanges();

    const logoutRequest = httpTestingController.expectOne(`${environment.apiUrl}/auth/logout`);

    expect(logoutRequest.request.method).toBe('POST');
    expect(logoutRequest.request.withCredentials).toBe(true);

    // The logout operation completes only after the server responds.
    logoutRequest.flush({ message: 'Logged out' });

    fixture.detectChanges();

    expect(element.textContent).not.toContain('Taylor Employee');
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
  });
});
