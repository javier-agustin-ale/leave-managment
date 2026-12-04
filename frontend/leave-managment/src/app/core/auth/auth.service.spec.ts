import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthResponse, User } from '../models/models';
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
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    authService = TestBed.inject(AuthService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
    localStorage.clear();
  });

  it('stores the login response and updates authentication signals', () => {
    const response: AuthResponse = {
      accessToken: 'access-token',
      user,
    };

    authService.login(user.email, 'password').subscribe();

    const request = httpTestingController.expectOne(
      `${environment.apiUrl}/auth/login`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      email: user.email,
      password: 'password',
    });
    request.flush(response);

    expect(authService.currentUser()).toEqual(user);
    expect(authService.isAuthenticated()).toBe(true);
    expect(authService.userRole()).toBe('EMPLOYEE');
    expect(authService.getAccessToken()).toBe('access-token');
    expect(localStorage.getItem('access_token')).toBe('access-token');
    expect(localStorage.getItem('user')).toBe(JSON.stringify(user));
  });

  it('refreshes and persists the current profile', () => {
    const updatedUser: User = { ...user, fullName: 'Updated Employee' };

    authService.refreshProfile().subscribe();

    const request = httpTestingController.expectOne(
      `${environment.apiUrl}/auth/me`,
    );
    expect(request.request.method).toBe('GET');
    request.flush(updatedUser);

    expect(authService.currentUser()).toEqual(updatedUser);
    expect(localStorage.getItem('user')).toBe(JSON.stringify(updatedUser));
  });
});
