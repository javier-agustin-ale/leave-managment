import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LoginResponse, User } from '../models/models';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let authService: AuthService;
  let httpTestingController: HttpTestingController;

  const user: User = {
    id: 'user-id',
    email: 'employee@example.com',
    fullName: 'Taylor Employee',
    role: 'EMPLOYEE',
    teamLeaderId: null,
    annualVacationAllowance: 20,
    mustChangePassword: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    authService = TestBed.inject(AuthService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('updates authentication state from the login response', () => {
    const response: LoginResponse = { user };

    authService.login(user.email, 'password').subscribe();

    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/login`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      email: user.email,
      password: 'password',
    });
    expect(request.request.withCredentials).toBe(true);

    request.flush(response);

    expect(authService.currentUser()).toEqual(user);
    expect(authService.isAuthenticated()).toBe(true);
    expect(authService.userRole()).toBe('EMPLOYEE');
    expect(authService.authState()).toBe('authenticated');
  });

  it('loads the current profile from the cookie-backed session', () => {
    const updatedUser: User = {
      ...user,
      fullName: 'Updated Employee',
    };

    authService.loadCurrentUser().subscribe();

    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/me`);

    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);

    request.flush(updatedUser);

    expect(authService.currentUser()).toEqual(updatedUser);
    expect(authService.isAuthenticated()).toBe(true);
    expect(authService.authState()).toBe('authenticated');
  });

  it('resolves an unauthenticated session as null', () => {
    authService.currentUser.set(user);

    let result: User | null | undefined;

    authService.loadCurrentUser().subscribe((currentUser) => {
      result = currentUser;
    });

    httpTestingController
      .expectOne(`${environment.apiUrl}/auth/me`)
      .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(result).toBeNull();
    expect(authService.currentUser()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
    expect(authService.authState()).toBe('unauthenticated');
  });

  it('allows initialization to complete when the API returns a server error', () => {
    let result: User | null | undefined;
    let requestError: unknown;

    authService.loadCurrentUser().subscribe({
      next: (currentUser) => {
        result = currentUser;
      },
      error: (error: unknown) => {
        requestError = error;
      },
    });

    httpTestingController
      .expectOne(`${environment.apiUrl}/auth/me`)
      .flush(
        { message: 'Internal server error' },
        { status: 500, statusText: 'Internal Server Error' },
      );

    expect(result).toBeNull();
    expect(requestError).toBeUndefined();
    expect(authService.currentUser()).toBeNull();
    expect(authService.authState()).toBe('unavailable');
  });

  it('marks the session unavailable when the backend cannot be reached', () => {
    let result: User | null | undefined;

    authService.loadCurrentUser().subscribe((currentUser) => {
      result = currentUser;
    });

    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/me`);

    request.error(new ProgressEvent('network error'));

    expect(result).toBeNull();
    expect(authService.currentUser()).toBeNull();
    expect(authService.authState()).toBe('unavailable');
  });

  it('clears authentication and navigates after the server confirms logout', () => {
    authService.currentUser.set(user);
    authService.authState.set('authenticated');

    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    authService.logout().subscribe();

    // The local session must remain intact while the request is pending.
    expect(authService.currentUser()).toEqual(user);
    expect(authService.authState()).toBe('authenticated');
    expect(navigateByUrl).not.toHaveBeenCalled();

    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/logout`);

    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);

    request.flush({ message: 'Logged out' });

    expect(authService.currentUser()).toBeNull();
    expect(authService.authState()).toBe('unauthenticated');
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('preserves the local session when the logout request fails', () => {
    authService.currentUser.set(user);
    authService.authState.set('authenticated');

    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    let requestError: unknown;

    authService.logout().subscribe({
      error: (error: unknown) => {
        requestError = error;
      },
    });

    httpTestingController
      .expectOne(`${environment.apiUrl}/auth/logout`)
      .flush(
        { message: 'Internal server error' },
        { status: 500, statusText: 'Internal Server Error' },
      );

    expect(requestError).toBeInstanceOf(HttpErrorResponse);
    expect(authService.currentUser()).toEqual(user);
    expect(authService.authState()).toBe('authenticated');
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
