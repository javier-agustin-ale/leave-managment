import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginResponse, User } from '../models/models';

export type AuthState = 'loading' | 'authenticated' | 'unauthenticated' | 'unavailable';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly currentUser = signal<User | null>(null);
  readonly authState = signal<AuthState>('loading');

  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly userRole = computed(() => this.currentUser()?.role ?? null);

  login(email: string, password: string): Observable<User> {
    return this.http
      .post<LoginResponse>(
        `${environment.apiUrl}/auth/login`,
        { email, password },
        { withCredentials: true },
      )
      .pipe(
        tap(({ user }) => {
          this.currentUser.set(user);
          this.authState.set('authenticated');
        }),
        map(({ user }) => user),
      );
  }

  requestPasswordReset(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/password-resets/request`, {
      email,
    });
  }

  loadCurrentUser(): Observable<User | null> {
    this.authState.set('loading');

    return this.http
      .get<User>(`${environment.apiUrl}/auth/me`, {
        withCredentials: true,
      })
      .pipe(
        tap((user) => {
          this.currentUser.set(user);
          this.authState.set('authenticated');
        }),
        catchError((error: unknown) => {
          this.currentUser.set(null);

          if (error instanceof HttpErrorResponse && error.status === 401) {
            this.authState.set('unauthenticated');
          } else {
            this.authState.set('unavailable');
          }

          return of(null);
        }),
      );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http
      .post<{ message: string }>(
        `${environment.apiUrl}/auth/change-password`,
        { currentPassword, newPassword },
        { withCredentials: true },
      )
      .pipe(
        tap(() => {
          this.currentUser.update((user) => (user ? { ...user, mustChangePassword: false } : null));
        }),
        map(() => undefined),
      );
  }

  logout(): Observable<void> {
    return this.http
      .post<{ message: string }>(`${environment.apiUrl}/auth/logout`, {}, { withCredentials: true })
      .pipe(
        tap(() => {
          this.currentUser.set(null);
          this.authState.set('unauthenticated');
          void this.router.navigateByUrl('/login');
        }),
        map(() => undefined),
      );
  }

  clearCurrentUser(): void {
    this.currentUser.set(null);
    this.authState.set('unauthenticated');
  }
}
