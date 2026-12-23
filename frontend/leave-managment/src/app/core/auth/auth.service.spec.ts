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

  it('updates in-memory authentication signals from the login response', () => {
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
  });

  it('loads the current profile from the cookie-backed session', () => {
    const updatedUser: User = { ...user, fullName: 'Updated Employee' };

    authService.loadCurrentUser().subscribe();

    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/me`);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush(updatedUser);

    expect(authService.currentUser()).toEqual(updatedUser);
    expect(authService.isAuthenticated()).toBe(true);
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
  });

  it('clears auth state but propagates unexpected profile-loading errors', () => {
    authService.currentUser.set(user);
    let requestError: unknown;

    authService.loadCurrentUser().subscribe({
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

    expect(requestError).toBeInstanceOf(HttpErrorResponse);
    expect(authService.currentUser()).toBeNull();
  });

  it('clears auth state, navigates, and posts logout', () => {
    authService.currentUser.set(user);
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    authService.logout().subscribe();

    expect(authService.currentUser()).toBeNull();
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ message: 'Logged out' });
  });
});
