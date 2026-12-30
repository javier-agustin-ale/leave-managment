import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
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
  private readonly pendingRequestCountState = signal<number | null>(null);

  readonly pendingRequestCount = this.pendingRequestCountState.asReadonly();

  getPendingRequests(): Observable<PendingPasswordResetRequest[]> {
    return this.http
      .get<PendingPasswordResetRequest[]>(`${this.endpoint}/requests`)
      .pipe(tap((requests) => this.pendingRequestCountState.set(requests.length)));
  }

  approveRequest(requestId: string): Observable<ApprovedPasswordReset> {
    return this.http.post<ApprovedPasswordReset>(
      `${this.endpoint}/requests/${requestId}/approve`,
      {},
    ).pipe(
      tap(() => {
        const count = this.pendingRequestCountState();
        if (count !== null) {
          this.pendingRequestCountState.set(Math.max(0, count - 1));
        }
      }),
    );
  }
}
