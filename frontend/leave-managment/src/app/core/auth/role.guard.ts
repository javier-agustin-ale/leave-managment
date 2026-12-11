import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from '../models/models';

export function roleGuard(allowedRoles: Role[]): CanActivateFn {
  return () => {
    const authService = inject(AuthService);
    const router = inject(Router);

    if (!authService.isAuthenticated()) {
      return router.createUrlTree(['/login']);
    }

    const role = authService.userRole();

    if (role !== null && allowedRoles.includes(role)) {
      return true;
    }

    return router.createUrlTree([
      role === 'ADMINISTRATOR' ? '/admin/availability' : '/my-space',
    ]);
  };
}
