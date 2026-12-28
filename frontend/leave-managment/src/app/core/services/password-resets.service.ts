import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PendingPasswordResetRequest {
  id: string;
  requestedAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface ApprovedPasswordReset {
  message: string;
  temporaryPassword: string;
  employee: {
    id: string;
    fullName: string;
    email: string;
  };
}

@Injectable({ providedIn: 'root' })
export class PasswordResetsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/password-resets`;

  getPendingRequests(): Observable<PendingPasswordResetRequest[]> {
    return this.http.get<PendingPasswordResetRequest[]>(`${this.endpoint}/requests`);
  }

  approveRequest(requestId: string): Observable<ApprovedPasswordReset> {
    return this.http.post<ApprovedPasswordReset>(
      `${this.endpoint}/requests/${requestId}/approve`,
      {},
    );
  }
}
