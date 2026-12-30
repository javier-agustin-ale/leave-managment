import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormField, email, form, minLength, required } from '@angular/forms/signals';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';

interface LoginCredentials {
  email: string;
  password: string;
}

interface DemoCredential {
  label: string;
  email: string;
  password: string;
  initials: string;
}

@Component({
  selector: 'app-login',
  imports: [FormField],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class LoginPage {
  private readonly authService = inject(AuthService);
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private passwordResetMessageTimeout: ReturnType<typeof setTimeout> | null = null;

  protected readonly credentials = signal<LoginCredentials>({
    email: '',
    password: '',
  });
  protected readonly loginForm = form(this.credentials, (path) => {
    required(path.email, { message: 'Enter your email address.' });
    email(path.email, { message: 'Enter a valid email address.' });
    required(path.password, { message: 'Enter your password.' });
    minLength(path.password, 6, {
      message: 'Your password must be at least 6 characters.',
    });
  });
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly showPasswordReset = signal(false);
  protected readonly isPasswordVisible = signal(false);
  protected readonly isRequestingPasswordReset = signal(false);
  protected readonly passwordResetMessage = signal<string | null>(null);
  protected readonly passwordResetError = signal<string | null>(null);
  protected readonly isAuthenticated = this.authService.isAuthenticated;
  protected readonly currentUser = this.authService.currentUser;

  protected readonly demoCredentials: readonly DemoCredential[] = [
    {
      label: 'Admin',
      email: 'admin@company.com',
      password: 'Admin123!',
      initials: 'A',
    },
    {
      label: 'Team Leader',
      email: 'leader@company.com',
      password: 'Leader123!',
      initials: 'TL',
    },
    {
      label: 'Employee',
      email: 'employee1@company.com',
      password: 'Employee123!',
      initials: 'E',
    },
  ];

  constructor() {
    this.destroyRef.onDestroy(() => this.clearPasswordResetMessageTimeout());
  }

  protected fillDemoCredentials(demo: DemoCredential): void {
    this.credentials.set({ email: demo.email, password: demo.password });
    this.errorMessage.set(null);
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault();

    if (this.showPasswordReset()) {
      this.requestPasswordReset();
      return;
    }

    this.loginForm().markAsTouched();

    if (this.loginForm().invalid() || this.isLoading()) {
      return;
    }

    this.errorMessage.set(null);
    this.isLoading.set(true);
    const { email: userEmail, password } = this.credentials();

    this.authService
      .login(userEmail.trim(), password)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (user) => {
          if (user.mustChangePassword) {
            void this.router.navigateByUrl('/change-password');
            return;
          }
          this.navigateToReturnUrl();
        },
        error: (error: unknown) => {
          this.errorMessage.set(this.getErrorMessage(error));
        },
      });
  }

  protected logout(): void {
    this.authService.logout().subscribe({
      error: (error: unknown) => console.error('Failed to clear the authentication cookie', error),
    });
  }

  protected togglePasswordReset(): void {
    this.showPasswordReset.update((visible) => !visible);
    this.errorMessage.set(null);
    this.clearPasswordResetMessageTimeout();
    this.passwordResetMessage.set(null);
    this.passwordResetError.set(null);
  }

  protected togglePasswordVisibility(): void {
    this.isPasswordVisible.update((visible) => !visible);
  }

  protected requestPasswordReset(): void {
    const email = this.credentials().email.trim();
    if (!email || this.loginForm.email().invalid()) {
      this.passwordResetError.set('Enter a valid work email above first.');
      return;
    }

    if (this.isRequestingPasswordReset()) {
      return;
    }

    this.passwordResetMessage.set(null);
    this.clearPasswordResetMessageTimeout();
    this.passwordResetError.set(null);
    this.isRequestingPasswordReset.set(true);
    this.authService
      .requestPasswordReset(email)
      .pipe(finalize(() => this.isRequestingPasswordReset.set(false)))
      .subscribe({
        next: ({ message }) => {
          this.showPasswordResetConfirmation(message);
          this.showPasswordReset.set(false);
        },
        error: (error: unknown) => {
          this.passwordResetError.set(this.getPasswordResetErrorMessage(error));
        },
      });
  }

  private showPasswordResetConfirmation(message: string): void {
    this.clearPasswordResetMessageTimeout();
    this.passwordResetMessage.set(message);
    this.passwordResetMessageTimeout = setTimeout(() => {
      this.passwordResetMessage.set(null);
      this.passwordResetMessageTimeout = null;
    }, 5000);
  }

  private clearPasswordResetMessageTimeout(): void {
    if (this.passwordResetMessageTimeout !== null) {
      clearTimeout(this.passwordResetMessageTimeout);
      this.passwordResetMessageTimeout = null;
    }
  }

  private navigateToReturnUrl(): void {
    const returnUrl = this.activatedRoute.snapshot.queryParamMap.get('returnUrl');

    if (returnUrl?.startsWith('/') && !returnUrl.startsWith('//')) {
      void this.router.navigateByUrl(returnUrl);
      return;
    }

    void this.router.navigateByUrl('/my-space');
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'We couldn’t reach the server. Check your connection and try again.';
      }

      if (error.status === 401) {
        return 'That email and password don’t match. Please try again.';
      }
    }

    return 'We couldn’t sign you in. Please try again.';
  }

  private getPasswordResetErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'We couldn’t reach the server. Check your connection and try again.';
      }

      if (error.status === 400) {
        return 'Enter a valid work email address.';
      }
    }

    return 'We couldn’t submit your password reset request. Please try again.';
  }
}
