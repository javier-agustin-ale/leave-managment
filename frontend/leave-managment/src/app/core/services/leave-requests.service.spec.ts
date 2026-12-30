import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { LeaveRequestsService } from './leave-requests.service';

describe('LeaveRequestsService', () => {
  let service: LeaveRequestsService;
  let httpTestingController: HttpTestingController;

  const endpoint = `${environment.apiUrl}/leave-requests`;

  beforeEach(() => {
    TestBed.resetTestingModule();

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LeaveRequestsService],
    });

    service = TestBed.inject(LeaveRequestsService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    if (httpTestingController) {
      httpTestingController.verify();
    }
  });

  it('uses the personal balance and request endpoints', () => {
    service.getMyBalance().subscribe();

    httpTestingController.expectOne(`${endpoint}/my-balance`).flush({
      allowance: 20,
      used: 2,
      pending: 1,
      available: 17,
    });

    service.getMyRequests().subscribe();

    httpTestingController.expectOne(`${endpoint}/my-requests`).flush([]);
  });

  it('gets team pending requests', () => {
    service.getTeamPendingRequests().subscribe();

    const request = httpTestingController.expectOne(`${endpoint}/team-pending`);

    expect(request.request.method).toBe('GET');

    request.flush([]);
  });

  it('gets eligible backup reviewers', () => {
    service.getBackupReviewers().subscribe();

    const request = httpTestingController.expectOne(`${endpoint}/backup-reviewers`);

    expect(request.request.method).toBe('GET');

    request.flush([
      {
        id: 'leader-id',
        fullName: 'Team Leader',
      },
    ]);
  });

  it('reviews a request through the expected endpoint', () => {
    const payload = {
      status: 'REJECTED' as const,
      reviewerComment: 'Insufficient coverage',
    };

    service.reviewRequest('request-id', payload).subscribe();

    const request = httpTestingController.expectOne(`${endpoint}/request-id/review`);

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(payload);

    request.flush({});
  });

  it('creates a request and cancels it through the expected endpoints', () => {
    const payload = {
      type: 'VACATION' as const,
      startDate: '2026-12-14',
      endDate: '2026-12-18',
      reason: 'Family trip',
      backupTeamLeaderId: 'backup-leader-id',
    };

    service.createRequest(payload).subscribe();

    const createRequest = httpTestingController.expectOne(endpoint);

    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual(payload);

    createRequest.flush({});

    service.cancelRequest('request-id').subscribe();

    const cancelRequest = httpTestingController.expectOne(`${endpoint}/request-id/cancel`);

    expect(cancelRequest.request.method).toBe('PATCH');

    cancelRequest.flush({});
  });
});
