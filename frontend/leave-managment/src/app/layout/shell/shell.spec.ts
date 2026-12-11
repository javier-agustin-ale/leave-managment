import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { environment } from '../../../environments/environment';
import { User } from '../../core/models/models';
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
  };

  beforeEach(() => {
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

    expect(navigation).toContain('My Space');
    expect(navigation).not.toContain('Team Approvals');
    expect(navigation).not.toContain('Company Availability');
    expect(navigation).not.toContain('Manage Users');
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
    expect(navigation).toContain('Team Approvals');
    expect(
      fixture.nativeElement.querySelector('[aria-label="1 pending team requests"]')?.textContent,
    ).toContain('1');
    expect(navigation).not.toContain('Company Availability');
    expect(navigation).not.toContain('Manage Users');
  });

  it('shows admin navigation only to administrators', () => {
    createShell({ ...employee, role: 'ADMINISTRATOR' });
    const navigation = fixture.nativeElement.querySelector('nav')?.textContent ?? '';
    expect(navigation).toContain('My Space');
    expect(navigation).not.toContain('Team Approvals');
    expect(navigation).toContain('Company Availability');
    expect(navigation).toContain('Manage Users');
  });

  it('toggles the mobile navigation and signs the user out', () => {
    createShell(employee);
    const element = fixture.nativeElement as HTMLElement;
    const openButton = element.querySelector(
      'button[aria-label="Open navigation"]',
    ) as HTMLButtonElement;

    openButton.click();
    fixture.detectChanges();

    expect(element.querySelector('header button[aria-label="Close navigation"]')).toBeTruthy();
    expect(
      element
        .querySelector('header button[aria-label="Close navigation"]')
        ?.getAttribute('aria-expanded'),
    ).toBe('true');

    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const signOutButton = Array.from(element.querySelectorAll('header button')).find(
      (button): button is HTMLButtonElement =>
        button instanceof HTMLButtonElement && button.textContent?.includes('Sign out') === true,
    );
    signOutButton?.click();
    fixture.detectChanges();

    expect(element.textContent).not.toContain('Taylor Employee');
    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ message: 'Logged out' });
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
  });
});
