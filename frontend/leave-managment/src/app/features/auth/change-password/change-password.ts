import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormField, form, minLength, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

@Component({
  selector: 'app-change-password',
  imports: [FormField],
  templateUrl: './change-password.html',
  styleUrl: './change-password.css',
})
export class ChangePasswordPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly passwords = signal<PasswordForm>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  protected readonly passwordForm = form(this.passwords, (path) => {
    required(path.currentPassword, {
      message: 'Enter your temporary password.',
    });

    required(path.newPassword, {
      message: 'Enter a new password.',
    });

    minLength(path.newPassword, 8, {
      message: 'Your password must contain at least 8 characters.',
    });

    required(path.confirmPassword, {
      message: 'Confirm your new password.',
    });
  });

  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    this.passwordForm().markAsTouched();

    if (this.passwordForm().invalid() || this.isLoading()) {
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = this.passwords();

    if (newPassword !== confirmPassword) {
      this.errorMessage.set('The passwords do not match.');
      return;
    }

    if (currentPassword === newPassword) {
      this.errorMessage.set('Your new password must be different from your temporary password.');
      return;
    }

    this.errorMessage.set(null);
    this.isLoading.set(true);

    this.authService
      .changePassword(currentPassword, newPassword)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: () => {
          void this.router.navigateByUrl('/my-space');
        },
        error: (error: unknown) => {
          this.errorMessage.set(this.getErrorMessage(error));
        },
      });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) {
        return error.error?.message ?? 'Please check your password and try again.';
      }

      if (error.status === 0) {
        return 'We couldn’t reach the server. Check your connection and try again.';
      }
    }

    return 'We couldn’t change your password. Please try again.';
  }
}
