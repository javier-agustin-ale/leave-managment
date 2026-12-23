import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { User } from '../models/models';
import { AuthService } from './auth.service';
import { authGuard } from './auth.guard';
import { roleGuard } from './role.guard';

describe('auth guards', () => {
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
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter([])],
    });
  });

  it('redirects unauthenticated users to login with their requested URL', () => {
    const decision = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/dashboard' } as RouterStateSnapshot),
    );

    expect(decision).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(decision as UrlTree)).toBe(
      '/login?returnUrl=%2Fdashboard',
    );
  });

  it('redirects users who must change their password', () => {
    const authService = TestBed.inject(AuthService);
    authService.currentUser.set({
      ...user,
      mustChangePassword: true,
    });

    const decision = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/my-space' } as RouterStateSnapshot),
    );

    expect(decision).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(decision as UrlTree)).toBe('/change-password');
  });

  it('allows users who must change their password to access the change-password route', () => {
    const authService = TestBed.inject(AuthService);
    authService.currentUser.set({
      ...user,
      mustChangePassword: true,
    });

    const decision = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/change-password' } as RouterStateSnapshot),
    );

    expect(decision).toBe(true);
  });

  it('allows authenticated users who have already changed their password', () => {
    const authService = TestBed.inject(AuthService);
    authService.currentUser.set(user);

    const decision = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/my-space' } as RouterStateSnapshot),
    );

    expect(decision).toBe(true);
  });

  it('allows only authenticated users with an allowed role', () => {
    const authService = TestBed.inject(AuthService);
    authService.currentUser.set(user);

    const administratorGuard = roleGuard(['ADMINISTRATOR']);
    const employeeGuard = roleGuard(['EMPLOYEE']);
    const route = {} as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;

    const deniedDecision = TestBed.runInInjectionContext(() => administratorGuard(route, state));

    expect(deniedDecision).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(deniedDecision as UrlTree)).toBe('/my-space');

    expect(TestBed.runInInjectionContext(() => employeeGuard(route, state))).toBe(true);

    authService.clearCurrentUser();

    const unauthenticatedDecision = TestBed.runInInjectionContext(() =>
      employeeGuard(route, state),
    );

    expect(unauthenticatedDecision).toBeInstanceOf(UrlTree);
  });
});
