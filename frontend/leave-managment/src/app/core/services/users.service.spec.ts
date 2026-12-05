import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let httpTestingController: HttpTestingController;
  const endpoint = `${environment.apiUrl}/users`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        UsersService,
      ],
    });
    service = TestBed.inject(UsersService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('gets the user list', () => {
    service.getUsers().subscribe();
    const request = httpTestingController.expectOne(endpoint);

    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('creates users with the supplied payload', () => {
    const payload = {
      email: 'employee@example.com',
      password: 'secure-password',
      fullName: 'Alex Employee',
      role: 'EMPLOYEE' as const,
      annualVacationAllowance: 20,
      teamLeaderId: 'leader-id',
    };

    service.createUser(payload).subscribe();
    const request = httpTestingController.expectOne(endpoint);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({});
  });

  it('updates and deactivates users through their id endpoints', () => {
    const payload = { teamLeaderId: null, isActive: false };

    service.updateUser('user-id', payload).subscribe();
    const updateRequest = httpTestingController.expectOne(
      `${endpoint}/user-id`,
    );
    expect(updateRequest.request.method).toBe('PATCH');
    expect(updateRequest.request.body).toEqual(payload);
    updateRequest.flush({});

    service.deactivateUser('user-id').subscribe();
    const deactivateRequest = httpTestingController.expectOne(
      `${endpoint}/user-id`,
    );
    expect(deactivateRequest.request.method).toBe('DELETE');
    deactivateRequest.flush({});
  });

  it('sends only provided company availability filters', () => {
    service
      .getCompanyAvailability({
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        status: 'ABSENT',
        teamLeaderId: 'leader-id',
      })
      .subscribe();
    const request = httpTestingController.expectOne(
      `${endpoint}/availability?startDate=2026-12-01&endDate=2026-12-31&status=ABSENT&teamLeaderId=leader-id`,
    );

    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys()).toEqual([
      'startDate',
      'endDate',
      'status',
      'teamLeaderId',
    ]);
    request.flush([]);

    service.getCompanyAvailability().subscribe();
    const unfilteredRequest = httpTestingController.expectOne(
      `${endpoint}/availability`,
    );
    expect(unfilteredRequest.request.params.keys()).toEqual([]);
    unfilteredRequest.flush([]);
  });
});
