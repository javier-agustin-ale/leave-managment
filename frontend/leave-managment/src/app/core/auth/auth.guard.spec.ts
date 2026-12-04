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
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter([])],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('redirects unauthenticated users to login with their requested URL', () => {
    const decision = TestBed.runInInjectionContext(() =>
      authGuard(
        {} as ActivatedRouteSnapshot,
        { url: '/dashboard' } as RouterStateSnapshot,
      ),
    );

    expect(decision).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(decision as UrlTree)).toBe(
      '/login?returnUrl=%2Fdashboard',
    );
  });

  it('allows only authenticated users with an allowed role', () => {
    localStorage.setItem('access_token', 'access-token');
    localStorage.setItem('user', JSON.stringify(user));

    const administratorGuard = roleGuard(['ADMINISTRATOR']);
    const employeeGuard = roleGuard(['EMPLOYEE']);
    const route = {} as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;

    const deniedDecision = TestBed.runInInjectionContext(() =>
      administratorGuard(route, state),
    );
    expect(deniedDecision).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(deniedDecision as UrlTree)).toBe(
      '/my-space',
    );
    expect(
      TestBed.runInInjectionContext(() => employeeGuard(route, state)),
    ).toBe(true);

    TestBed.inject(AuthService).logout();
    const unauthenticatedDecision = TestBed.runInInjectionContext(() =>
      employeeGuard(route, state),
    );
    expect(unauthenticatedDecision).toBeInstanceOf(UrlTree);
  });
});
