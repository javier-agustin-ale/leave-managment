import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const apiOrigin = new URL(environment.apiUrl).origin;
  const requestUrl = new URL(request.url, environment.apiUrl);

  if (requestUrl.origin !== apiOrigin) {
    return next(request);
  }

  return next(request.clone({ withCredentials: true })).pipe(
    catchError((error: unknown) => {
      const expectedUnauthorized =
        requestUrl.pathname === '/auth/me' || requestUrl.pathname === '/auth/login';
      if (error instanceof HttpErrorResponse && error.status === 401 && !expectedUnauthorized) {
        authService.clearCurrentUser();
        void router.navigateByUrl('/login');
      }

      return throwError(() => error);
    }),
  );
};
