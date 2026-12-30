import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type SlackConnectionStatus = 'NOT_CONFIGURED' | 'PENDING' | 'CONNECTED' | 'FAILED';

export interface SlackIntegrationConfiguration {
  companyId: string;
  enabled: boolean;
  webhookConfigured: boolean;
  channelName: string | null;
  passwordResetNotificationsEnabled: boolean;
  passwordResetWebhookConfigured: boolean;
  passwordResetChannelName: string | null;
  connectionStatus: SlackConnectionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ConfigureSlackIntegrationPayload {
  enabled?: boolean;
  webhookUrl?: string | null;
  channelName?: string | null;
  passwordResetNotificationsEnabled?: boolean;
  passwordResetWebhookUrl?: string | null;
  passwordResetChannelName?: string | null;
}

export interface CompanyEmailNotificationSettings {
  companyId: string;
  emailEnabled: boolean;
  updatedAt: string;
  senderAddress: string | null;
}

export type IntegrationTestResult =
  | { success: true }
  | {
      success: false;
      code:
        | 'configuration_error'
        | 'http_error'
        | 'invalid_message'
        | 'invalid_response'
        | 'missing_company_context'
        | 'not_configured'
        | 'provider_unavailable'
        | 'request_timeout'
        | 'transport_error'
        | 'not_implemented';
    };

@Injectable({ providedIn: 'root' })
export class IntegrationsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/notifications`;

  getSlackConfiguration(): Observable<SlackIntegrationConfiguration> {
    return this.http.get<SlackIntegrationConfiguration>(`${this.endpoint}/slack-integration`);
  }

  configureSlack(
    payload: ConfigureSlackIntegrationPayload,
  ): Observable<SlackIntegrationConfiguration> {
    return this.http.patch<SlackIntegrationConfiguration>(
      `${this.endpoint}/slack-integration`,
      payload,
    );
  }

  removeSlack(): Observable<void> {
    return this.http.delete<void>(`${this.endpoint}/slack-integration`);
  }

  testSlackConnection(): Observable<IntegrationTestResult> {
    return this.http.post<IntegrationTestResult>(`${this.endpoint}/slack-integration/test`, {});
  }

  testPasswordResetSlackConnection(): Observable<IntegrationTestResult> {
    return this.http.post<IntegrationTestResult>(
      `${this.endpoint}/slack-integration/test-password-reset`,
      {},
    );
  }

  getEmailSettings(): Observable<CompanyEmailNotificationSettings> {
    return this.http.get<CompanyEmailNotificationSettings>(`${this.endpoint}/email-settings`);
  }

  updateEmailSettings(emailEnabled: boolean): Observable<CompanyEmailNotificationSettings> {
    return this.http.patch<CompanyEmailNotificationSettings>(`${this.endpoint}/email-settings`, {
      emailEnabled,
    });
  }
}
