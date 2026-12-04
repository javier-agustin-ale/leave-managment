import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthResponse, User } from '../models/models';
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
  };

  beforeEach(() => {
    localStorage.clear();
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
    httpTestingController.verify();
    localStorage.clear();
  });

  it('sends the bearer token and logs out on an API unauthorized response', () => {
    const response: AuthResponse = {
      accessToken: 'access-token',
      user,
    };
    localStorage.setItem('access_token', response.accessToken);
    localStorage.setItem('user', JSON.stringify(user));

    const authService = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    let requestError: unknown;
    TestBed.inject(HttpClient)
      .get(`${environment.apiUrl}/users`)
      .subscribe({ error: (error: unknown) => (requestError = error) });

    const request = httpTestingController.expectOne(
      `${environment.apiUrl}/users`,
    );
    expect(request.request.headers.get('Authorization')).toBe(
      'Bearer access-token',
    );
    request.flush(
      { message: 'Unauthorized' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(requestError).toBeInstanceOf(HttpErrorResponse);
    expect(authService.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });
});
