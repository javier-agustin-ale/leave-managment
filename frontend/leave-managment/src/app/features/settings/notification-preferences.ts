import { Component, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import {
  NotificationPreferencesService,
  UserNotificationPreferences,
} from '../../core/services/notification-preferences.service';

@Component({
  selector: 'app-notification-preferences',
  templateUrl: './notification-preferences.html',
})
export class NotificationPreferences {
  private readonly preferencesService = inject(NotificationPreferencesService);

  protected readonly preferences = signal<UserNotificationPreferences | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);

  constructor() {
    this.loadPreferences();
  }

  protected loadPreferences(): void {
    this.error.set(null);
    this.isLoading.set(true);
    this.preferencesService
      .getPreferences()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (preferences) => this.preferences.set(preferences),
        error: () => this.error.set('Unable to load your notification preferences. Try again.'),
      });
  }

  protected saveEmailPreference(emailEnabled: boolean): void {
    const previousPreferences = this.preferences();
    if (!previousPreferences?.emailAvailable || this.isSaving()) {
      return;
    }

    this.error.set(null);
    this.success.set(null);
    this.isSaving.set(true);
    this.preferences.set({ ...previousPreferences, emailEnabled });
    this.preferencesService
      .updateEmailPreference(emailEnabled)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (preferences) => {
          this.preferences.set(preferences);
          this.success.set('Your email notification preference has been saved.');
        },
        error: () => {
          this.preferences.set(previousPreferences);
          this.error.set('Unable to save your preference. Your previous choice is unchanged.');
        },
      });
  }
}
