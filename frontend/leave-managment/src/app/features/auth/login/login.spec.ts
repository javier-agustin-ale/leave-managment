import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LoginResponse, User } from '../../../core/models/models';
import { environment } from '../../../../environments/environment';
import { LoginPage } from './login';

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let httpTestingController: HttpTestingController;

  const user: User = {
    id: 'admin-id',
    email: 'admin@company.com',
    fullName: 'System Administrator',
    role: 'ADMINISTRATOR',
    teamLeaderId: null,
    annualVacationAllowance: 20,
    mustChangePassword: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', component: LoginPage }]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginPage);
    httpTestingController = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('fills the form with seeded admin demo credentials', () => {
    const demoButton = fixture.nativeElement.querySelector(
      '[aria-label="Fill Admin demo credentials"]',
    ) as HTMLButtonElement;

    demoButton.click();
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('#email') as HTMLInputElement).value).toBe(
      'admin@company.com',
    );

    expect((fixture.nativeElement.querySelector('#password') as HTMLInputElement).value).toBe(
      'Admin123!',
    );
  });

  it('shows field validation errors when submitted empty', () => {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#email-error')?.textContent).toContain(
      'Enter your email address.',
    );

    expect(fixture.nativeElement.querySelector('#password-error')?.textContent).toContain(
      'Enter your password.',
    );

    httpTestingController.expectNone(`${environment.apiUrl}/auth/login`);
  });

  it('shows a clear error alert when login is rejected', () => {
    const demoButton = fixture.nativeElement.querySelector(
      '[aria-label="Fill Admin demo credentials"]',
    ) as HTMLButtonElement;

    demoButton.click();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/login`);

    request.flush(
      { statusCode: 401, message: 'Invalid email or password' },
      { status: 401, statusText: 'Unauthorized' },
    );

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'That email and password don’t match.',
    );
  });

  it('redirects users who must change their temporary password', () => {
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    const demoButton = fixture.nativeElement.querySelector(
      '[aria-label="Fill Admin demo credentials"]',
    ) as HTMLButtonElement;

    demoButton.click();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const response: LoginResponse = {
      user: {
        ...user,
        mustChangePassword: true,
      },
    };

    httpTestingController.expectOne(`${environment.apiUrl}/auth/login`).flush(response);

    fixture.detectChanges();

    expect(navigateByUrl).toHaveBeenCalledWith('/change-password');
  });

  it('navigates to the default page after a successful login', () => {
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    const demoButton = fixture.nativeElement.querySelector(
      '[aria-label="Fill Admin demo credentials"]',
    ) as HTMLButtonElement;

    demoButton.click();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const response: LoginResponse = { user };

    httpTestingController.expectOne(`${environment.apiUrl}/auth/login`).flush(response);

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Welcome, System Administrator.');

    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(navigateByUrl).toHaveBeenCalledWith('/my-space');
  });

  it('navigates to the requested URL after a successful login', async () => {
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/login?returnUrl=%2Fadmin%2Fusers');

    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const demoButton = fixture.nativeElement.querySelector(
      '[aria-label="Fill Admin demo credentials"]',
    ) as HTMLButtonElement;

    demoButton.click();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    httpTestingController.expectOne(`${environment.apiUrl}/auth/login`).flush({ user });

    expect(navigateByUrl).toHaveBeenCalledWith('/admin/users');
  });

  it('redirects to password change instead of the requested URL when required', async () => {
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/login?returnUrl=%2Fadmin%2Fusers');

    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const demoButton = fixture.nativeElement.querySelector(
      '[aria-label="Fill Admin demo credentials"]',
    ) as HTMLButtonElement;

    demoButton.click();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    httpTestingController.expectOne(`${environment.apiUrl}/auth/login`).flush({
      user: {
        ...user,
        mustChangePassword: true,
      },
    });

    expect(navigateByUrl).toHaveBeenCalledWith('/change-password');
    expect(navigateByUrl).not.toHaveBeenCalledWith('/admin/users');
  });
});
