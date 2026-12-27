import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormField, form, minLength, required } from '@angular/forms/signals';
import { NgTemplateOutlet } from '@angular/common';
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
  imports: [FormField, NgTemplateOutlet],
  templateUrl: './change-password.html',
  styleUrl: './change-password.css',
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class ChangePasswordPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly presentation = input<'page' | 'modal'>('page');
  readonly closed = output<void>();

  protected readonly passwords = signal<PasswordForm>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  protected readonly passwordsMatch = computed(
    () => this.passwords().newPassword === this.passwords().confirmPassword,
  );

  protected readonly isMandatory = signal(false);

  protected readonly showCurrentPassword = signal(false);
  protected readonly showNewPassword = signal(false);
  protected readonly showConfirmPassword = signal(false);

  protected readonly passwordForm = form(this.passwords, (path) => {
    required(path.currentPassword, {
      message: 'Enter your current password.',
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

  constructor() {
    this.isMandatory.set(this.authService.currentUser()?.mustChangePassword ?? false);
  }

  protected toggleCurrentPasswordVisibility(): void {
    this.showCurrentPassword.update((visible) => !visible);
  }

  protected toggleNewPasswordVisibility(): void {
    this.showNewPassword.update((visible) => !visible);
  }

  protected toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword.update((visible) => !visible);
  }

  protected close(): void {
    if (this.isMandatory() || this.isLoading()) {
      return;
    }

    this.closed.emit();
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    this.passwordForm().markAsTouched();

    if (this.passwordForm().invalid() || !this.passwordsMatch() || this.isLoading()) {
      return;
    }

    const { currentPassword, newPassword } = this.passwords();

    if (currentPassword === newPassword) {
      this.errorMessage.set('Your new password must be different from your current password.');
      return;
    }

    this.errorMessage.set(null);
    this.isLoading.set(true);

    this.authService
      .changePassword(currentPassword, newPassword)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: () => {
          if (this.isMandatory()) {
            void this.router.navigateByUrl('/my-space');
            return;
          }

          this.closed.emit();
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
