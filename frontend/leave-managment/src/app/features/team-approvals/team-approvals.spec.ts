import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ViewportScroller } from '@angular/common';
import { ActivatedRoute, convertToParamMap, provideRouter, type ParamMap } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { LeaveRequest } from '../../core/models/models';
import { LeaveRequestsService } from '../../core/services/leave-requests.service';
import { TeamApprovals } from './team-approvals';

function makeRequest(id: string, fullName: string, workingDays = 5): LeaveRequest {
  return {
    id,
    userId: `user-${id}`,
    user: {
      id: `user-${id}`,
      fullName,
      email: `${fullName.toLowerCase().replace(' ', '.')}@example.com`,
    },
    type: 'VACATION',
    startDate: '2026-12-14',
    endDate: '2026-12-18',
    startAfternoon: false,
    endMorning: false,
    workingDays,
    reason: 'Family trip',
    reviewerComment: null,
    status: 'PENDING',
    createdAt: '2026-11-20T12:00:00.000Z',
    updatedAt: '2026-11-20T12:00:00.000Z',
  };
}

describe('TeamApprovals', () => {
  let httpTestingController: HttpTestingController;
  let leaveRequestsService: LeaveRequestsService;
  let routeQueryParams: ParamMap;

  beforeEach(() => {
    routeQueryParams = convertToParamMap({});
    TestBed.configureTestingModule({
      imports: [TeamApprovals],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            get snapshot() {
              return { queryParamMap: routeQueryParams };
            },
          },
        },
      ],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
    leaveRequestsService = TestBed.inject(LeaveRequestsService);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('scrolls to the request identified by the notification link', async () => {
    routeQueryParams = convertToParamMap({ requestId: 'request-1' });
    const viewportScroller = TestBed.inject(ViewportScroller);
    const scrollToAnchor = vi
      .spyOn(viewportScroller, 'scrollToAnchor')
      .mockImplementation(() => {});
    const fixture = TestBed.createComponent(TeamApprovals);
    fixture.detectChanges();

    httpTestingController
      .expectOne(`${environment.apiUrl}/leave-requests/team-pending`)
      .flush([makeRequest('request-1', 'Ada Lovelace')]);
    fixture.detectChanges();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    expect(fixture.nativeElement.querySelector('#leave-request-request-1')).not.toBeNull();
    expect(scrollToAnchor).toHaveBeenCalledExactlyOnceWith('leave-request-request-1');
  });

  it('shows loading and empty states, then renders requests and reviews them', () => {
    const fixture = TestBed.createComponent(TeamApprovals);
    fixture.detectChanges();

    const endpoint = `${environment.apiUrl}/leave-requests/team-pending`;
    expect(
      fixture.nativeElement.querySelector('[aria-label="Loading pending requests"]'),
    ).not.toBeNull();

    const initialRequest = httpTestingController.expectOne(endpoint);
    expect(initialRequest.request.method).toBe('GET');
    initialRequest.flush([]);
    fixture.detectChanges();
    expect(leaveRequestsService.teamPendingRequestCount()).toBe(0);

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Team Approvals');
    expect(
      fixture.nativeElement.querySelector('[aria-label="Team approval summary"]').textContent,
    ).toContain('0');
    expect(
      fixture.nativeElement.querySelector('[aria-label="No pending requests"]').textContent,
    ).toContain('All caught up!');

    fixture.nativeElement.querySelector('button').click();
    const refreshRequest = httpTestingController.expectOne(endpoint);
    expect(refreshRequest.request.method).toBe('GET');
    refreshRequest.flush([
      makeRequest('request-1', 'Ada Lovelace', 0.5),
      makeRequest('request-2', 'Grace Hopper'),
    ]);
    fixture.detectChanges();
    expect(leaveRequestsService.teamPendingRequestCount()).toBe(2);

    expect(
      fixture.nativeElement.querySelector('[aria-label="Team approval summary"]').textContent,
    ).toContain('2');
    const requestCard = fixture.nativeElement.querySelector(
      '[aria-label="Pending team requests"] article',
    );
    expect(requestCard.textContent).toContain('Ada Lovelace');
    expect(requestCard.textContent).toContain('ada.lovelace@example.com');
    expect(requestCard.textContent).toContain('Vacation');
    expect(requestCard.textContent).toContain('Dec 14, 2026');
    expect(requestCard.textContent).toContain('0.5 working day');
    expect(requestCard.textContent).toContain('Family trip');
    expect(requestCard.textContent).toContain('Submitted Nov 20, 2026');
    expect(
      fixture.nativeElement.querySelector('[aria-label="Reject request from Ada Lovelace"]'),
    ).not.toBeNull();

    fixture.nativeElement.querySelector('[aria-label="Approve request from Ada Lovelace"]').click();
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain('Ada Lovelace');
    expect(dialog.textContent).toContain('Vacation');
    expect(dialog.textContent).toContain('Dec 14, 2026');
    expect(dialog.textContent).toContain('0.5 working day');
    const comment = dialog.querySelector('textarea');
    comment.value = '  Coverage is available.  ';
    comment.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    dialog.querySelector('[aria-label="Confirm approval"]').click();

    const reviewRequest = httpTestingController.expectOne(
      `${environment.apiUrl}/leave-requests/request-1/review`,
    );
    expect(reviewRequest.request.method).toBe('PATCH');
    expect(reviewRequest.request.body).toEqual({
      status: 'APPROVED',
      reviewerComment: 'Coverage is available.',
    });
    reviewRequest.flush({});
    fixture.detectChanges();
    expect(leaveRequestsService.teamPendingRequestCount()).toBe(1);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Request approved');
    expect(
      fixture.nativeElement.querySelector('[aria-label="Pending team requests"]').textContent,
    ).not.toContain('Ada Lovelace');
    expect(
      fixture.nativeElement.querySelector('[aria-label="Team approval summary"]').textContent,
    ).toContain('1');
  });

  it('keeps the dialog open and shows API errors when a request is no longer pending', () => {
    const fixture = TestBed.createComponent(TeamApprovals);
    fixture.detectChanges();
    httpTestingController
      .expectOne(`${environment.apiUrl}/leave-requests/team-pending`)
      .flush([makeRequest('request-1', 'Ada Lovelace')]);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('[aria-label="Reject request from Ada Lovelace"]').click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[aria-label="Confirm rejection"]').click();

    const reviewRequest = httpTestingController.expectOne(
      `${environment.apiUrl}/leave-requests/request-1/review`,
    );
    expect(reviewRequest.request.body).toEqual({ status: 'REJECTED' });
    reviewRequest.flush(
      { message: 'Only pending leave requests can be reviewed' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Only pending leave requests can be reviewed',
    );
    expect(
      fixture.nativeElement.querySelector('[aria-label="Pending team requests"]').textContent,
    ).toContain('Ada Lovelace');
  });

  it('uses the administrator queue and review endpoint for administrators', () => {
    TestBed.inject(AuthService).currentUser.set({
      id: 'admin-id',
      email: 'admin@example.com',
      fullName: 'Admin User',
      role: 'ADMINISTRATOR',
      teamLeaderId: null,
      annualVacationAllowance: 20,
      mustChangePassword: false,
    });
    const fixture = TestBed.createComponent(TeamApprovals);
    fixture.detectChanges();

    const pending = httpTestingController.expectOne(
      `${environment.apiUrl}/leave-requests/admin-pending`,
    );
    pending.flush([makeRequest('request-1', 'Top Level Leader')]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Leader Approvals');
    expect(
      fixture.nativeElement.querySelector('[aria-label="Pending leader requests"]'),
    ).not.toBeNull();

    fixture.nativeElement
      .querySelector('[aria-label="Approve request from Top Level Leader"]')
      .click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[aria-label="Confirm approval"]').click();

    const review = httpTestingController.expectOne(
      `${environment.apiUrl}/leave-requests/request-1/admin-review`,
    );
    expect(review.request.method).toBe('PATCH');
    expect(review.request.body).toEqual({ status: 'APPROVED' });
    review.flush({});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Request approved');
  });
});
