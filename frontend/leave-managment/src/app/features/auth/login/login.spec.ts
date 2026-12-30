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
    vi.useRealTimers();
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

  it('submits reset mode without a password and returns to sign in with the generic response', () => {
    const demoButton = fixture.nativeElement.querySelector(
      '[aria-label="Fill Employee demo credentials"]',
    ) as HTMLButtonElement;
    demoButton.click();
    fixture.detectChanges();

    const passwordInput = fixture.nativeElement.querySelector('#password') as HTMLInputElement;
    passwordInput.value = '';
    passwordInput.dispatchEvent(new Event('input', { bubbles: true }));

    const resetToggle = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Forgot password?'));
    (resetToggle as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#password')).toBeNull();
    expect(fixture.nativeElement.querySelector('form button[type="submit"]')?.textContent).toContain(
      'Request reset',
    );

    const requestButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Request reset'));
    (requestButton as HTMLButtonElement).click();

    const request = httpTestingController.expectOne(
      `${environment.apiUrl}/password-resets/request`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'employee1@company.com' });
    vi.useFakeTimers();
    request.flush({
      message:
        'If an active account matches that email address, a password reset request has been submitted.',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'If an active account matches that email address, a password reset request has been submitted.',
    );
    expect(fixture.nativeElement.querySelector('#password')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('form button[type="submit"]')?.textContent).toContain(
      'Sign in',
    );
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();

    vi.advanceTimersByTime(4999);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
  });

  it('shows a reset email error without attempting a request when the email is invalid', () => {
    const resetToggle = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Forgot password?'));
    (resetToggle as HTMLButtonElement).click();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Enter a valid work email above first.',
    );
    httpTestingController.expectNone(`${environment.apiUrl}/password-resets/request`);
    httpTestingController.expectNone(`${environment.apiUrl}/auth/login`);
  });

  it('returns to sign in from reset mode without submitting a request', () => {
    const resetToggle = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Forgot password?'));
    (resetToggle as HTMLButtonElement).click();
    fixture.detectChanges();

    const backButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Back to sign in'));
    (backButton as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#password')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('form button[type="submit"]')?.textContent).toContain(
      'Sign in',
    );
    httpTestingController.expectNone(`${environment.apiUrl}/password-resets/request`);
  });

  it('toggles password visibility without changing the entered value', () => {
    const demoButton = fixture.nativeElement.querySelector(
      '[aria-label="Fill Employee demo credentials"]',
    ) as HTMLButtonElement;
    demoButton.click();
    fixture.detectChanges();

    const passwordInput = fixture.nativeElement.querySelector('#password') as HTMLInputElement;
    const visibilityButton = fixture.nativeElement.querySelector(
      '[aria-controls="password"]',
    ) as HTMLButtonElement;

    expect(passwordInput.type).toBe('password');
    expect(visibilityButton.getAttribute('aria-label')).toBe('Show characters');
    visibilityButton.click();
    fixture.detectChanges();

    expect(passwordInput.type).toBe('text');
    expect(passwordInput.value).toBe('Employee123!');
    expect(visibilityButton.getAttribute('aria-label')).toBe('Hide characters');
    expect(visibilityButton.getAttribute('aria-pressed')).toBe('true');

    visibilityButton.click();
    fixture.detectChanges();

    expect(passwordInput.type).toBe('password');
    expect(visibilityButton.getAttribute('aria-label')).toBe('Show characters');
    expect(passwordInput.value).toBe('Employee123!');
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
