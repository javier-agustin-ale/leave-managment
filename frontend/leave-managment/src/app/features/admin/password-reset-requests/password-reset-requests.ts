import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import {
  PasswordResetsService,
  PendingPasswordResetRequest,
} from '../../../core/services/password-resets.service';

@Component({
  selector: 'app-admin-password-reset-requests',
  templateUrl: './password-reset-requests.html',
})
export class AdminPasswordResetRequests {
  private readonly passwordResets = inject(PasswordResetsService);

  protected readonly requests = signal<PendingPasswordResetRequest[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly approvingRequestId = signal<string | null>(null);
  protected readonly temporaryPassword = signal<string | null>(null);
  protected readonly generatedFor = signal<{ fullName: string; email: string } | null>(null);
  protected readonly copyMessage = signal<string | null>(null);

  constructor() {
    this.refreshRequests();
  }

  protected refreshRequests(): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.passwordResets
      .getPendingRequests()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (requests) => this.requests.set(requests),
        error: (error: unknown) => this.loadError.set(this.getErrorMessage(error)),
      });
  }

  protected approveRequest(request: PendingPasswordResetRequest): void {
    if (this.approvingRequestId()) {
      return;
    }

    this.actionError.set(null);
    this.temporaryPassword.set(null);
    this.generatedFor.set(null);
    this.copyMessage.set(null);
    this.approvingRequestId.set(request.id);
    this.passwordResets
      .approveRequest(request.id)
      .pipe(finalize(() => this.approvingRequestId.set(null)))
      .subscribe({
        next: (result) => {
          this.requests.update((requests) => requests.filter(({ id }) => id !== request.id));
          this.temporaryPassword.set(result.temporaryPassword);
          this.generatedFor.set(result.employee);
        },
        error: (error: unknown) => this.actionError.set(this.getErrorMessage(error)),
      });
  }

  protected copyTemporaryPassword(): void {
    const password = this.temporaryPassword();
    if (!password) {
      return;
    }

    if (!navigator.clipboard?.writeText) {
      this.copyMessage.set('Select and copy the password manually.');
      return;
    }

    void navigator.clipboard
      .writeText(password)
      .then(() => this.copyMessage.set('Copied to clipboard.'))
      .catch(() => this.copyMessage.set('Select and copy the password manually.'));
  }

  protected requestedAt(value: string): string {
    return new Date(value).toLocaleString();
  }

  protected dismissPassword(): void {
    this.temporaryPassword.set(null);
    this.generatedFor.set(null);
    this.copyMessage.set(null);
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
        responseMessage.every((message) => typeof message === 'string')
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
