import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  LeaveRequest,
  RequestableLeaveType,
  TeamLeaderSummary,
  LeaveBalances,
} from '../models/models';

export interface CreateLeaveRequestPayload {
  type: RequestableLeaveType;
  startDate: string;
  endDate: string;
  startAfternoon?: boolean;
  endMorning?: boolean;
  reason?: string;
  backupTeamLeaderId?: string;
}

@Injectable({ providedIn: 'root' })
export class LeaveRequestsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/leave-requests`;

  readonly teamPendingRequestCount = signal<number | null>(null);
  readonly adminPendingRequestCount = signal<number | null>(null);

  setTeamPendingRequestCount(count: number): void {
    this.teamPendingRequestCount.set(count);
  }

  setAdminPendingRequestCount(count: number): void {
    this.adminPendingRequestCount.set(count);
  }

  getMyBalance(year?: number): Observable<LeaveBalances> {
    let params = new HttpParams();
    if (year !== undefined) {
      params = params.set('year', year);
    }

    return this.http.get<LeaveBalances>(`${this.endpoint}/my-balance`, {
      params,
    });
  }

  getMyRequests(): Observable<LeaveRequest[]> {
    return this.http.get<LeaveRequest[]>(`${this.endpoint}/my-requests`);
  }

  getBackupReviewers(): Observable<TeamLeaderSummary[]> {
    return this.http.get<TeamLeaderSummary[]>(`${this.endpoint}/backup-reviewers`);
  }

  getTeamPendingRequests(): Observable<LeaveRequest[]> {
    return this.http.get<LeaveRequest[]>(`${this.endpoint}/team-pending`);
  }

  getAdminPendingRequests(): Observable<LeaveRequest[]> {
    return this.http.get<LeaveRequest[]>(`${this.endpoint}/admin-pending`);
  }

  getPendingRequestCount(): Observable<number> {
    return this.http.get<number>(`${this.endpoint}/pending-count`);
  }

  reviewRequest(
    id: string,
    payload: { status: 'APPROVED' | 'REJECTED'; reviewerComment?: string },
  ): Observable<LeaveRequest> {
    return this.http.patch<LeaveRequest>(`${this.endpoint}/${id}/review`, payload);
  }

  reviewAdminRequest(
    id: string,
    payload: { status: 'APPROVED' | 'REJECTED'; reviewerComment?: string },
  ): Observable<LeaveRequest> {
    return this.http.patch<LeaveRequest>(`${this.endpoint}/${id}/admin-review`, payload);
  }

  createRequest(payload: CreateLeaveRequestPayload): Observable<LeaveRequest> {
    return this.http.post<LeaveRequest>(this.endpoint, payload);
  }

  cancelRequest(id: string): Observable<LeaveRequest> {
    return this.http.patch<LeaveRequest>(`${this.endpoint}/${id}/cancel`, {});
  }
}
