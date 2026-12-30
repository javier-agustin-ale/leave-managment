import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { User } from '../models/models';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let httpTestingController: HttpTestingController;

  const user: User = {
    id: 'user-id',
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
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    if (httpTestingController) {
      httpTestingController.verify();
    }
  });

  it('sends credentials and clears auth state on an API unauthorized response', () => {
    const authService = TestBed.inject(AuthService);
    authService.currentUser.set(user);

    const router = TestBed.inject(Router);

    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    let requestError: unknown;

    TestBed.inject(HttpClient)
      .get(`${environment.apiUrl}/users`)
      .subscribe({
        error: (error: unknown) => {
          requestError = error;
        },
      });

    const request = httpTestingController.expectOne(`${environment.apiUrl}/users`);

    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.has('Authorization')).toBe(false);

    request.flush(
      { message: 'Unauthorized' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    expect(requestError).toBeInstanceOf(HttpErrorResponse);
    expect(authService.isAuthenticated()).toBe(false);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('does not redirect for an unauthenticated current-user hydration request', () => {
    const authService = TestBed.inject(AuthService);
    authService.currentUser.set(user);

    const router = TestBed.inject(Router);

    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    let requestError: unknown;

    TestBed.inject(HttpClient)
      .get(`${environment.apiUrl}/auth/me`)
      .subscribe({
        error: (error: unknown) => {
          requestError = error;
        },
      });

    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/me`);

    expect(request.request.withCredentials).toBe(true);

    request.flush(
      { message: 'Unauthorized' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    expect(requestError).toBeInstanceOf(HttpErrorResponse);
    expect(authService.currentUser()).toEqual(user);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('does not redirect on invalid login credentials', () => {
    const router = TestBed.inject(Router);

    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    TestBed.inject(HttpClient)
      .post(`${environment.apiUrl}/auth/login`, {})
      .subscribe({
        error: () => undefined,
      });

    const request = httpTestingController.expectOne(`${environment.apiUrl}/auth/login`);

    request.flush(
      { message: 'Unauthorized' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('preserves the password-change flag when the current user is authenticated', () => {
    const authService = TestBed.inject(AuthService);

    const userRequiringPasswordChange: User = {
      ...user,
      mustChangePassword: true,
    };

    authService.currentUser.set(userRequiringPasswordChange);

    expect(authService.currentUser()?.mustChangePassword).toBe(true);
    expect(authService.isAuthenticated()).toBe(true);
  });
});
