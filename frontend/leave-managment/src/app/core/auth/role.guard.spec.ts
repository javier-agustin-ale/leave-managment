import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AuthService } from './auth.service';
import { roleGuard } from './role.guard';

describe('roleGuard', () => {
  it('redirects administrators away from employee self-service', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient()],
    });
    TestBed.inject(AuthService).currentUser.set({
      id: 'admin-id',
      email: 'admin@example.com',
      fullName: 'Admin User',
      role: 'ADMINISTRATOR',
      teamLeaderId: null,
      annualVacationAllowance: 20,
      mustChangePassword: true,
    });

    const guard = roleGuard(['EMPLOYEE', 'TEAM_LEADER']);
    const result = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

    expect(result).toBeInstanceOf(UrlTree);
    if (result instanceof UrlTree) {
      expect(TestBed.inject(Router).serializeUrl(result)).toBe('/admin/availability');
    }
  });
});
