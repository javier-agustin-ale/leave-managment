import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormField, disabled, form, maxLength, pattern, required } from '@angular/forms/signals';
import { finalize } from 'rxjs';
import {
  CompanyEmailNotificationSettings,
  IntegrationsService,
  SlackIntegrationConfiguration,
} from '../../../core/services/integrations.service';
import { CompanyHolidayLocation } from './company-holiday-location';

interface SlackDraft {
  enabled: boolean;
  webhookUrl: string;
  channelName: string;
  passwordResetNotificationsEnabled: boolean;
  passwordResetWebhookUrl: string;
  passwordResetChannelName: string;
}

const EMPTY_SLACK_DRAFT: SlackDraft = {
  enabled: false,
  webhookUrl: '',
  channelName: '',
  passwordResetNotificationsEnabled: false,
  passwordResetWebhookUrl: '',
  passwordResetChannelName: '',
};

interface EmailDraft {
  emailEnabled: boolean;
}

@Component({
  selector: 'app-admin-integrations',
  imports: [FormField, CompanyHolidayLocation],
  templateUrl: './integrations.html',
})
export class AdminIntegrations {
  private readonly integrationsService = inject(IntegrationsService);

  protected readonly slackConfiguration = signal<SlackIntegrationConfiguration | null>(null);
  protected readonly emailSettings = signal<CompanyEmailNotificationSettings | null>(null);
  protected readonly slackDraft = signal<SlackDraft>({ ...EMPTY_SLACK_DRAFT });
  protected readonly emailDraft = signal<EmailDraft>({ emailEnabled: false });
  protected readonly isLoadingSlack = signal(true);
  protected readonly isLoadingEmail = signal(true);
  protected readonly slackLoadError = signal<string | null>(null);
  protected readonly emailLoadError = signal<string | null>(null);
  protected readonly slackSaveError = signal<string | null>(null);
  protected readonly emailSaveError = signal<string | null>(null);
  protected readonly slackActionError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly isSavingSlack = signal(false);
  protected readonly isSavingEmail = signal(false);
  protected readonly isTestingSlack = signal(false);
  protected readonly isRemovingSlack = signal(false);

  protected readonly slackForm = form(this.slackDraft, (path) => {
    required(path.webhookUrl, {
      message: 'Enter the webhook URL before enabling Slack.',
      when: () => this.slackDraft().enabled && !this.slackConfiguration()?.webhookConfigured,
    });
    pattern(
      path.webhookUrl,
      /^https:\/\/(?:hooks\.slack\.com|hooks\.slack-gov\.com)\/services\/[^/]+\/[^/]+\/[^/]+\/?$/i,
      { message: 'Enter a valid Slack Incoming Webhook URL.' },
    );
    maxLength(path.webhookUrl, 2048, {
      message: 'The webhook URL must be 2048 characters or fewer.',
    });
    maxLength(path.channelName, 80, {
      message: 'The channel name must be 80 characters or fewer.',
    });
    required(path.passwordResetWebhookUrl, {
      message: 'Enter the webhook URL before enabling password reset notifications.',
      when: () =>
        this.slackDraft().passwordResetNotificationsEnabled &&
        !this.slackConfiguration()?.passwordResetWebhookConfigured,
    });
    pattern(
      path.passwordResetWebhookUrl,
      /^https:\/\/(?:hooks\.slack\.com|hooks\.slack-gov\.com)\/services\/[^/]+\/[^/]+\/[^/]+\/?$/i,
      { message: 'Enter a valid Slack Incoming Webhook URL.' },
    );
    maxLength(path.passwordResetWebhookUrl, 2048, {
      message: 'The webhook URL must be 2048 characters or fewer.',
    });
    required(path.passwordResetChannelName, {
      message: 'Enter a distinct Slack channel name before enabling password reset notifications.',
      when: () => this.slackDraft().passwordResetNotificationsEnabled,
    });
    maxLength(path.passwordResetChannelName, 80, {
      message: 'The channel name must be 80 characters or fewer.',
    });
    disabled(path.webhookUrl, {
      when: () => this.isSavingSlack() || this.isTestingSlack() || this.isRemovingSlack(),
    });
    disabled(path.channelName, {
      when: () => this.isSavingSlack() || this.isTestingSlack() || this.isRemovingSlack(),
    });
    disabled(path.passwordResetWebhookUrl, {
      when: () => this.isSavingSlack() || this.isTestingSlack() || this.isRemovingSlack(),
    });
    disabled(path.passwordResetChannelName, {
      when: () => this.isSavingSlack() || this.isTestingSlack() || this.isRemovingSlack(),
    });
    disabled(path.enabled, {
      when: () => this.isSavingSlack() || this.isTestingSlack() || this.isRemovingSlack(),
    });
    disabled(path.passwordResetNotificationsEnabled, {
      when: () => this.isSavingSlack() || this.isTestingSlack() || this.isRemovingSlack(),
    });
  });
  protected readonly emailForm = form(this.emailDraft, (path) => {
    disabled(path.emailEnabled, { when: () => this.isSavingEmail() });
  });

  constructor() {
    this.refreshSlackConfiguration();
    this.refreshEmailSettings();
  }

  protected refreshSlackConfiguration(): void {
    this.isLoadingSlack.set(true);
    this.slackLoadError.set(null);
    this.integrationsService
      .getSlackConfiguration()
      .pipe(finalize(() => this.isLoadingSlack.set(false)))
      .subscribe({
        next: (configuration) => {
          this.slackConfiguration.set(configuration);
          this.slackDraft.set({
            enabled: configuration.enabled,
            webhookUrl: '',
            channelName: configuration.channelName ?? '',
            passwordResetNotificationsEnabled: configuration.passwordResetNotificationsEnabled,
            passwordResetWebhookUrl: '',
            passwordResetChannelName: configuration.passwordResetChannelName ?? '',
          });
        },
        error: (error: unknown) => {
          this.slackLoadError.set(this.getErrorMessage(error));
        },
      });
  }

  protected refreshEmailSettings(): void {
    this.isLoadingEmail.set(true);
    this.emailLoadError.set(null);
    this.integrationsService
      .getEmailSettings()
      .pipe(finalize(() => this.isLoadingEmail.set(false)))
      .subscribe({
        next: (settings) => {
          this.emailSettings.set(settings);
          this.emailDraft.set({ emailEnabled: settings.emailEnabled });
        },
        error: (error: unknown) => {
          this.emailLoadError.set(this.getErrorMessage(error));
        },
      });
  }

  protected saveSlackSettings(event: SubmitEvent): void {
    event.preventDefault();
    this.slackForm().markAsTouched();
    if (
      this.slackForm().invalid() ||
      this.isSavingSlack() ||
      this.isTestingSlack() ||
      this.isRemovingSlack()
    ) {
      return;
    }

    const draft = this.slackDraft();
    const payload = {
      enabled: draft.enabled,
      channelName: draft.channelName.trim() || null,
      passwordResetNotificationsEnabled: draft.passwordResetNotificationsEnabled,
      passwordResetChannelName: draft.passwordResetChannelName.trim() || null,
      ...(draft.webhookUrl.trim() ? { webhookUrl: draft.webhookUrl.trim() } : {}),
      ...(draft.passwordResetWebhookUrl.trim()
        ? { passwordResetWebhookUrl: draft.passwordResetWebhookUrl.trim() }
        : {}),
    };
    this.slackSaveError.set(null);
    this.slackActionError.set(null);
    this.successMessage.set(null);
    this.isSavingSlack.set(true);
    this.integrationsService
      .configureSlack(payload)
      .pipe(finalize(() => this.isSavingSlack.set(false)))
      .subscribe({
        next: (configuration) => {
          this.slackConfiguration.set(configuration);
          this.slackDraft.set({
            enabled: configuration.enabled,
            webhookUrl: '',
            channelName: configuration.channelName ?? '',
            passwordResetNotificationsEnabled: configuration.passwordResetNotificationsEnabled,
            passwordResetWebhookUrl: '',
            passwordResetChannelName: configuration.passwordResetChannelName ?? '',
          });
          this.successMessage.set('Slack integration settings saved.');
        },
        error: (error: unknown) => {
          this.slackSaveError.set(this.getErrorMessage(error));
        },
      });
  }

  protected saveEmailSettings(event: SubmitEvent): void {
    event.preventDefault();
    if (this.isSavingEmail()) {
      return;
    }

    this.emailSaveError.set(null);
    this.successMessage.set(null);
    this.isSavingEmail.set(true);
    this.integrationsService
      .updateEmailSettings(this.emailDraft().emailEnabled)
      .pipe(finalize(() => this.isSavingEmail.set(false)))
      .subscribe({
        next: (settings) => {
          this.emailSettings.set(settings);
          this.emailDraft.set({ emailEnabled: settings.emailEnabled });
          this.successMessage.set('Email notification settings saved.');
        },
        error: (error: unknown) => {
          this.emailSaveError.set(this.getErrorMessage(error));
        },
      });
  }

  protected testSlackConnection(): void {
    if (
      this.isTestingSlack() ||
      this.isSavingSlack() ||
      this.isRemovingSlack() ||
      !this.slackConfiguration()?.webhookConfigured
    ) {
      return;
    }

    this.slackActionError.set(null);
    this.successMessage.set(null);
    this.isTestingSlack.set(true);
    this.integrationsService
      .testSlackConnection()
      .pipe(finalize(() => this.isTestingSlack.set(false)))
      .subscribe({
        next: (result) => {
          if (result.success) {
            const configuration = this.slackConfiguration();
            if (configuration) {
              this.slackConfiguration.set({
                ...configuration,
                connectionStatus: 'CONNECTED',
              });
            }
            this.successMessage.set('Slack connection test succeeded.');
          } else {
            const configuration = this.slackConfiguration();
            if (configuration && result.code !== 'not_configured') {
              this.slackConfiguration.set({
                ...configuration,
                connectionStatus: 'FAILED',
              });
            }
            this.slackActionError.set(
              result.code === 'not_configured'
                ? 'Add a Slack webhook URL before testing the connection.'
                : 'Slack connection test failed. Check the webhook and try again.',
            );
          }
        },
        error: (error: unknown) => {
          this.slackActionError.set(this.getErrorMessage(error));
        },
      });
  }

  protected testPasswordResetSlackConnection(): void {
    if (
      this.isTestingSlack() ||
      this.isSavingSlack() ||
      this.isRemovingSlack() ||
      !this.slackConfiguration()?.passwordResetWebhookConfigured
    ) {
      return;
    }

    this.slackActionError.set(null);
    this.successMessage.set(null);
    this.isTestingSlack.set(true);
    this.integrationsService
      .testPasswordResetSlackConnection()
      .pipe(finalize(() => this.isTestingSlack.set(false)))
      .subscribe({
        next: (result) => {
          if (result.success) {
            this.successMessage.set('Password reset Slack connection test succeeded.');
          } else {
            this.slackActionError.set(
              result.code === 'not_configured'
                ? 'Add a password reset Slack webhook URL before testing the connection.'
                : 'Password reset Slack connection test failed. Check the webhook and try again.',
            );
          }
        },
        error: (error: unknown) => {
          this.slackActionError.set(this.getErrorMessage(error));
        },
      });
  }

  protected removeSlackIntegration(): void {
    if (
      this.isRemovingSlack() ||
      this.isSavingSlack() ||
      this.isTestingSlack() ||
      !window.confirm('Remove the saved Slack integration?')
    ) {
      return;
    }

    this.slackActionError.set(null);
    this.successMessage.set(null);
    this.isRemovingSlack.set(true);
    this.integrationsService
      .removeSlack()
      .pipe(finalize(() => this.isRemovingSlack.set(false)))
      .subscribe({
        next: () => {
          this.slackConfiguration.set(null);
          this.slackDraft.set({ ...EMPTY_SLACK_DRAFT });
          this.successMessage.set('Slack integration removed.');
          this.refreshSlackConfiguration();
        },
        error: (error: unknown) => {
          this.slackActionError.set(this.getErrorMessage(error));
        },
      });
  }

  protected slackStatusLabel(): string {
    const configuration = this.slackConfiguration();
    if (!configuration?.webhookConfigured) {
      return 'Not connected';
    }

    switch (configuration.connectionStatus) {
      case 'CONNECTED':
        return configuration.enabled ? 'Connected' : 'Connected · Disabled';
      case 'PENDING':
        return 'Connection not tested';
      case 'FAILED':
        return 'Connection failed';
      case 'NOT_CONFIGURED':
        return 'Not connected';
    }
  }

  protected slackStatusClass(): string {
    const configuration = this.slackConfiguration();
    if (!configuration?.webhookConfigured) {
      return 'bg-slate-100 text-slate-700';
    }

    switch (configuration.connectionStatus) {
      case 'CONNECTED':
        return configuration.enabled
          ? 'bg-emerald-50 text-emerald-800'
          : 'bg-slate-100 text-slate-700';
      case 'FAILED':
        return 'bg-rose-50 text-rose-800';
      case 'PENDING':
        return 'bg-amber-50 text-amber-800';
      case 'NOT_CONFIGURED':
        return 'bg-slate-100 text-slate-700';
    }
  }

  protected dismissSuccessMessage(): void {
    this.successMessage.set(null);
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
