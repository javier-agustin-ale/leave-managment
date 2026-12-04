import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthResponse, Role, User } from '../models/models';

const ACCESS_TOKEN_KEY = 'access_token';
const USER_KEY = 'user';

function isRole(value: unknown): value is Role {
  return (
    value === 'EMPLOYEE' ||
    value === 'TEAM_LEADER' ||
    value === 'ADMINISTRATOR'
  );
}

function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const user = value as Record<string, unknown>;
  return (
    typeof user['id'] === 'string' &&
    typeof user['email'] === 'string' &&
    typeof user['fullName'] === 'string' &&
    isRole(user['role']) &&
    (typeof user['teamLeaderId'] === 'string' ||
      user['teamLeaderId'] === null) &&
    typeof user['annualVacationAllowance'] === 'number'
  );
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storedSession = this.readStoredSession();
  private readonly accessToken = signal(this.storedSession.accessToken);

  readonly currentUser = signal<User | null>(this.storedSession.user);
  readonly isAuthenticated = computed(
    () => this.accessToken() !== null && this.currentUser() !== null,
  );
  readonly userRole = computed(() => this.currentUser()?.role ?? null);

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/login`, {
        email,
        password,
      })
      .pipe(tap((response) => this.saveSession(response)));
  }

  logout(): void {
    this.accessToken.set(null);
    this.currentUser.set(null);
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  refreshProfile(): Observable<User> {
    return this.http
      .get<User>(`${environment.apiUrl}/auth/me`)
      .pipe(
        tap((user) => {
          localStorage.setItem(USER_KEY, JSON.stringify(user));
          this.currentUser.set(user);
        }),
      );
  }

  getAccessToken(): string | null {
    return this.accessToken();
  }

  private saveSession(response: AuthResponse): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, response.accessToken);
    localStorage.setItem(USER_KEY, JSON.stringify(response.user));
    this.accessToken.set(response.accessToken);
    this.currentUser.set(response.user);
  }

  private readStoredSession(): {
    accessToken: string | null;
    user: User | null;
  } {
    const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY);
    const serializedUser = localStorage.getItem(USER_KEY);

    if (!accessToken || !serializedUser) {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      return { accessToken: null, user: null };
    }

    let user: unknown;
    try {
      user = JSON.parse(serializedUser);
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }

      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      return { accessToken: null, user: null };
    }

    if (!isUser(user)) {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      return { accessToken: null, user: null };
    }

    return { accessToken, user };
  }
}
