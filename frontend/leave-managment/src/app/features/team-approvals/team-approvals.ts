import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { LeaveRequest } from '../../core/models/models';
import { LeaveRequestsService } from '../../core/services/leave-requests.service';

@Component({
  selector: 'app-team-approvals',
  templateUrl: './team-approvals.html',
})
export class TeamApprovals {
  private readonly leaveRequestsService = inject(LeaveRequestsService);

  protected readonly pendingRequests = signal<LeaveRequest[] | null>(null);
  protected readonly pendingRequestCount = computed(
    () => this.pendingRequests()?.length ?? 0,
  );
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
    this.refreshRequests();
  }

  protected refreshRequests(): void {
    if (this.isLoading()) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.leaveRequestsService
      .getTeamPendingRequests()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (requests) => this.pendingRequests.set(requests),
        error: (error: unknown) => {
          this.errorMessage.set(this.getErrorMessage(error));
        },
      });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const responseMessage =
        typeof error.error === 'object' && error.error !== null
          ? error.error['message']
          : null;
      if (typeof responseMessage === 'string') {
        return responseMessage;
      }
      if (
        Array.isArray(responseMessage) &&
        responseMessage.every((message: unknown) => typeof message === 'string')
      ) {
        return responseMessage.join(' ');
      }
      if (error.status === 0) {
        return 'We couldn’t reach the server. Check your connection and try again.';
      }
    }

    return 'Something went wrong. Please try again.';
  }
}
