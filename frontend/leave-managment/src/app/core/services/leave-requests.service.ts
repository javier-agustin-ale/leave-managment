import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  LeaveRequest,
  LeaveType,
  VacationBalance,
} from '../models/models';

export interface CreateLeaveRequestPayload {
  type: LeaveType;
  startDate: string;
  endDate: string;
  startAfternoon?: boolean;
  endMorning?: boolean;
  reason?: string;
}

@Injectable({ providedIn: 'root' })
export class LeaveRequestsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/leave-requests`;

  getMyBalance(): Observable<VacationBalance> {
    return this.http.get<VacationBalance>(`${this.endpoint}/my-balance`);
  }

  getMyRequests(): Observable<LeaveRequest[]> {
    return this.http.get<LeaveRequest[]>(`${this.endpoint}/my-requests`);
  }

  getTeamPendingRequests(): Observable<LeaveRequest[]> {
    return this.http.get<LeaveRequest[]>(`${this.endpoint}/team-pending`);
  }

  reviewRequest(
    id: string,
    payload: { status: 'APPROVED' | 'REJECTED'; reviewerComment?: string },
  ): Observable<LeaveRequest> {
    return this.http.patch<LeaveRequest>(
      `${this.endpoint}/${id}/review`,
      payload,
    );
  }

  createRequest(payload: CreateLeaveRequestPayload): Observable<LeaveRequest> {
    return this.http.post<LeaveRequest>(this.endpoint, payload);
  }

  cancelRequest(id: string): Observable<LeaveRequest> {
    return this.http.patch<LeaveRequest>(`${this.endpoint}/${id}/cancel`, {});
  }
}
