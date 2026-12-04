import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { User } from '../../core/models/models';
import { Shell } from './shell';

describe('Shell', () => {
  let fixture: ComponentFixture<Shell>;

  const createShell = (user: User): void => {
    localStorage.setItem('access_token', 'test-token');
    localStorage.setItem('user', JSON.stringify(user));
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
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Shell],
      providers: [provideHttpClient(), provideRouter([])],
    });
  });

  afterEach(() => {
    localStorage.clear();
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
    const navigation = fixture.nativeElement.querySelector('nav')?.textContent ?? '';
    expect(navigation).toContain('My Space');
    expect(navigation).toContain('Team Approvals');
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

    expect(
      element.querySelector('header button[aria-label="Close navigation"]'),
    ).toBeTruthy();
    expect(
      element
        .querySelector('header button[aria-label="Close navigation"]')
        ?.getAttribute('aria-expanded'),
    ).toBe('true');

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const signOutButton = Array.from(
      element.querySelectorAll('header button'),
    ).find(
      (button): button is HTMLButtonElement =>
        button instanceof HTMLButtonElement &&
        button.textContent?.includes('Sign out') === true,
    );
    signOutButton?.click();
    fixture.detectChanges();

    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(element.textContent).not.toContain('Taylor Employee');
  });
});
