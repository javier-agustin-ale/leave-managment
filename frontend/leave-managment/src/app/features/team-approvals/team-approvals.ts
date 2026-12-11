import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { finalize } from 'rxjs';
import { LeaveRequest, LeaveType } from '../../core/models/models';
import { LeaveRequestsService } from '../../core/services/leave-requests.service';
import { formatWorkingDaysLabel } from '../../shared/utils/working-days.util';

type ReviewStatus = 'APPROVED' | 'REJECTED';

interface ReviewDraft {
  reviewerComment: string;
}

@Component({
  selector: 'app-team-approvals',
  imports: [DatePipe, FormField],
  templateUrl: './team-approvals.html',
})
export class TeamApprovals {
  private readonly leaveRequestsService = inject(LeaveRequestsService);

  protected readonly formatWorkingDaysLabel = formatWorkingDaysLabel;
  protected readonly pendingRequests = signal<LeaveRequest[] | null>(null);
  protected readonly pendingRequestCount = computed(() => this.pendingRequests()?.length ?? 0);
  protected readonly isLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly reviewDialog = signal<{
    request: LeaveRequest;
    status: ReviewStatus;
  } | null>(null);
  protected readonly reviewDraft = signal<ReviewDraft>({
    reviewerComment: '',
  });
  protected readonly reviewForm = form(this.reviewDraft);
  protected readonly isSubmittingReview = signal(false);
  protected readonly reviewError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  constructor() {
    this.refreshRequests();
  }

  protected refreshRequests(): void {
    if (this.isLoading() || this.isSubmittingReview()) {
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);
    this.leaveRequestsService
      .getTeamPendingRequests()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (requests) => {
          this.pendingRequests.set(requests);
          this.leaveRequestsService.setTeamPendingRequestCount(requests.length);
        },
        error: (error: unknown) => {
          this.error.set(this.getErrorMessage(error));
        },
      });
  }

  protected openReviewDialog(request: LeaveRequest, status: ReviewStatus): void {
    if (this.isLoading() || this.isSubmittingReview()) {
      return;
    }

    this.reviewDialog.set({ request, status });
    this.reviewDraft.set({ reviewerComment: '' });
    this.reviewError.set(null);
  }

  protected closeReviewDialog(): void {
    if (this.isSubmittingReview()) {
      return;
    }

    this.reviewDialog.set(null);
    this.reviewDraft.set({ reviewerComment: '' });
    this.reviewError.set(null);
  }

  protected confirmReview(event: SubmitEvent): void {
    event.preventDefault();
    const review = this.reviewDialog();
    if (!review || this.isSubmittingReview()) {
      return;
    }

    const reviewerComment = this.reviewDraft().reviewerComment.trim();
    const payload = {
      status: review.status,
      ...(reviewerComment ? { reviewerComment } : {}),
    };

    this.isSubmittingReview.set(true);
    this.reviewError.set(null);
    this.leaveRequestsService
      .reviewRequest(review.request.id, payload)
      .pipe(finalize(() => this.isSubmittingReview.set(false)))
      .subscribe({
        next: () => {
          this.pendingRequests.update((requests) => {
            const remainingRequests =
              requests?.filter((pendingRequest) => pendingRequest.id !== review.request.id) ?? null;
            this.leaveRequestsService.setTeamPendingRequestCount(remainingRequests?.length ?? 0);
            return remainingRequests;
          });
          this.successMessage.set(
            review.status === 'APPROVED' ? 'Request approved' : 'Request rejected',
          );
          this.reviewDialog.set(null);
          this.reviewDraft.set({ reviewerComment: '' });
        },
        error: (error: unknown) => {
          this.reviewError.set(this.getErrorMessage(error));
        },
      });
  }

  protected dismissSuccessMessage(): void {
    this.successMessage.set(null);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.reviewDialog()) {
      this.closeReviewDialog();
    }
  }

  protected employeeInitials(fullName: string | undefined): string {
    if (!fullName?.trim()) {
      return 'TM';
    }

    return fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
  }

  protected typeLabel(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'Vacation';
      case 'PERSONAL':
        return 'Personal Day';
      case 'SICK':
        return 'Sick Leave';
    }
  }

  protected typeClass(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'bg-indigo-50 text-indigo-700';
      case 'PERSONAL':
        return 'bg-violet-50 text-violet-700';
      case 'SICK':
        return 'bg-sky-50 text-sky-700';
    }
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const responseMessage =
        typeof error.error === 'object' && error.error !== null ? error.error['message'] : null;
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
