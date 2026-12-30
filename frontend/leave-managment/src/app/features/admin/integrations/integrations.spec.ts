import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AdminIntegrations } from './integrations';

const endpoint = `${environment.apiUrl}/notifications`;
const holidaysEndpoint = `${environment.apiUrl}/holidays`;

describe('AdminIntegrations', () => {
  let fixture: ComponentFixture<AdminIntegrations>;
  let httpTestingController: HttpTestingController;

  const createPage = (): void => {
    fixture = TestBed.createComponent(AdminIntegrations);
    fixture.detectChanges();
  };

  const flushInitialSettings = (
    slack: Record<string, unknown> = {
      companyId: 'company-id',
      enabled: false,
      webhookConfigured: false,
      channelName: null,
      connectionStatus: 'NOT_CONFIGURED',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    },
    email: Record<string, unknown> = {
      companyId: 'company-id',
      emailEnabled: false,
      updatedAt: '2026-12-12T10:00:00.000Z',
      senderAddress: 'notifications@example.com',
    },
  ): void => {
    httpTestingController.expectOne(`${endpoint}/slack-integration`).flush({
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookConfigured: false,
      passwordResetChannelName: null,
      ...slack,
    });
    httpTestingController.expectOne(`${endpoint}/email-settings`).flush(email);
    httpTestingController.expectOne(`${holidaysEndpoint}/settings`).flush({
      id: 'default',
      countryCode: 'DE',
      countryName: 'Germany',
      regionCode: null,
    });
    httpTestingController.expectOne(`${holidaysEndpoint}/regions?countryCode=DE`).flush([]);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminIntegrations],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
    vi.restoreAllMocks();
  });

  it('loads Slack and email connection states independently', () => {
    createPage();
    const slackRequest = httpTestingController.expectOne(`${endpoint}/slack-integration`);
    const emailRequest = httpTestingController.expectOne(`${endpoint}/email-settings`);
    const holidaySettingsRequest = httpTestingController.expectOne(`${holidaysEndpoint}/settings`);
    expect(slackRequest.request.method).toBe('GET');
    expect(emailRequest.request.method).toBe('GET');
    expect(holidaySettingsRequest.request.method).toBe('GET');
    slackRequest.flush({
      companyId: 'company-id',
      enabled: true,
      webhookConfigured: true,
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookConfigured: false,
      passwordResetChannelName: null,
      connectionStatus: 'CONNECTED',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });
    emailRequest.flush({
      companyId: 'company-id',
      emailEnabled: true,
      updatedAt: '2026-12-12T10:00:00.000Z',
      senderAddress: 'notifications@example.com',
    });
    holidaySettingsRequest.flush({
      id: 'default',
      countryCode: 'DE',
      countryName: 'Germany',
      regionCode: null,
    });
    httpTestingController.expectOne(`${holidaysEndpoint}/regions?countryCode=DE`).flush([]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toContain('Integrations & Configuration');
    expect(element.textContent).toContain('Company holiday location');
    expect(element.textContent).toContain('Germany (DE)');
    expect(element.textContent).toContain('Connected');
    expect(element.textContent).toContain('Email notifications');
    expect(element.textContent).toContain('notifications@example.com');
    expect(element.textContent).toContain('Enabled');
    expect((element.querySelector('#slack-webhook') as HTMLInputElement).value).toBe('');
  });

  it('saves company email settings and shows success feedback', () => {
    createPage();
    flushInitialSettings();

    const checkbox = fixture.nativeElement.querySelector('#email-enabled') as HTMLInputElement;
    checkbox.click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('form')[1] as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

    const request = httpTestingController.expectOne(`${endpoint}/email-settings`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ emailEnabled: true });
    request.flush({
      companyId: 'company-id',
      emailEnabled: true,
      updatedAt: '2026-12-12T10:00:00.000Z',
      senderAddress: 'notifications@example.com',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Email notification settings saved.');
  });

  it('validates the Slack webhook URL before sending a request', () => {
    createPage();
    flushInitialSettings();

    const webhook = fixture.nativeElement.querySelector('#slack-webhook') as HTMLInputElement;
    webhook.value = 'https://hooks.slack.com/services/invalid';
    webhook.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

    httpTestingController.expectNone(`${endpoint}/slack-integration`);
    expect(fixture.nativeElement.textContent).toContain(
      'Enter a valid Slack Incoming Webhook URL.',
    );
  });

  it('shows meaningful API errors when Slack settings cannot be saved', () => {
    createPage();
    flushInitialSettings();

    const webhook = fixture.nativeElement.querySelector('#slack-webhook') as HTMLInputElement;
    webhook.value = 'https://hooks.slack.com/services/T00000000/B00000000/secret-token';
    webhook.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

    const request = httpTestingController.expectOne(`${endpoint}/slack-integration`);
    expect(request.request.method).toBe('PATCH');
    request.flush(
      { message: 'Slack integration could not be saved.' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Slack integration could not be saved.');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('saves Slack configuration once and clears the secret input afterward', () => {
    createPage();
    flushInitialSettings();

    const secret = 'https://hooks.slack.com/services/T00000000/B00000000/secret-token';
    const webhook = fixture.nativeElement.querySelector('#slack-webhook') as HTMLInputElement;
    const channel = fixture.nativeElement.querySelector('#slack-channel') as HTMLInputElement;
    const enabled = fixture.nativeElement.querySelector('#slack-enabled') as HTMLInputElement;
    webhook.value = secret;
    webhook.dispatchEvent(new Event('input', { bubbles: true }));
    channel.value = 'leave-notifications';
    channel.dispatchEvent(new Event('input', { bubbles: true }));
    enabled.click();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const request = httpTestingController.expectOne(`${endpoint}/slack-integration`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      enabled: true,
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetChannelName: null,
      webhookUrl: secret,
    });
    request.flush({
      companyId: 'company-id',
      enabled: true,
      webhookConfigured: true,
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookConfigured: false,
      passwordResetChannelName: null,
      connectionStatus: 'PENDING',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });
    fixture.detectChanges();

    expect(webhook.type).toBe('password');
    expect(webhook.value).toBe('');
    expect(channel.value).toBe('leave-notifications');
    expect(fixture.nativeElement.textContent).not.toContain(secret);
    expect(fixture.nativeElement.textContent).toContain('leave-notifications');
    expect(fixture.nativeElement.textContent).toContain('Slack integration settings saved.');
  });

  it('configures and tests a distinct password reset Slack channel', () => {
    createPage();
    flushInitialSettings();

    const secret = 'https://hooks.slack.com/services/T00000000/B00000000/password-reset-token';
    const webhook = fixture.nativeElement.querySelector(
      '#password-reset-slack-webhook',
    ) as HTMLInputElement;
    const channel = fixture.nativeElement.querySelector(
      '#password-reset-slack-channel',
    ) as HTMLInputElement;
    const enabled = fixture.nativeElement.querySelector(
      '#password-reset-slack-enabled',
    ) as HTMLInputElement;
    webhook.value = secret;
    webhook.dispatchEvent(new Event('input', { bubbles: true }));
    channel.value = 'password-reset-requests';
    channel.dispatchEvent(new Event('input', { bubbles: true }));
    enabled.click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

    const configureRequest = httpTestingController.expectOne(`${endpoint}/slack-integration`);
    expect(configureRequest.request.body).toEqual({
      enabled: false,
      channelName: null,
      passwordResetNotificationsEnabled: true,
      passwordResetChannelName: 'password-reset-requests',
      passwordResetWebhookUrl: secret,
    });
    configureRequest.flush({
      companyId: 'company-id',
      enabled: false,
      webhookConfigured: false,
      channelName: null,
      passwordResetNotificationsEnabled: true,
      passwordResetWebhookConfigured: true,
      passwordResetChannelName: 'password-reset-requests',
      connectionStatus: 'NOT_CONFIGURED',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });
    fixture.detectChanges();

    const testButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) =>
      button.textContent?.includes('Test password reset channel'),
    ) as HTMLButtonElement;
    testButton.click();
    const testRequest = httpTestingController.expectOne(
      `${endpoint}/slack-integration/test-password-reset`,
    );
    expect(testRequest.request.method).toBe('POST');
    testRequest.flush({ success: true });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Password reset Slack connection test succeeded.',
    );
    expect(fixture.nativeElement.textContent).toContain('password-reset-requests');
    expect(fixture.nativeElement.textContent).not.toContain(secret);
  });

  it('saves the enabled state when disabling an existing Slack integration', () => {
    createPage();
    flushInitialSettings({
      companyId: 'company-id',
      enabled: true,
      webhookConfigured: true,
      channelName: 'leave-notifications',
      connectionStatus: 'CONNECTED',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });

    const enabled = fixture.nativeElement.querySelector('#slack-enabled') as HTMLInputElement;
    enabled.click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

    const request = httpTestingController.expectOne(`${endpoint}/slack-integration`);
    expect(request.request.body).toEqual({
      enabled: false,
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetChannelName: null,
    });
    request.flush({
      companyId: 'company-id',
      enabled: false,
      webhookConfigured: true,
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookConfigured: false,
      passwordResetChannelName: null,
      connectionStatus: 'CONNECTED',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Connected · Disabled');
  });

  it('tests a configured Slack integration and updates its connection status', () => {
    createPage();
    flushInitialSettings({
      companyId: 'company-id',
      enabled: true,
      webhookConfigured: true,
      channelName: 'leave-notifications',
      connectionStatus: 'PENDING',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });

    const buttons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    const testButton = Array.from(buttons).find((button) =>
      button.textContent?.includes('Test connection'),
    ) as HTMLButtonElement;
    testButton.click();
    fixture.detectChanges();

    const request = httpTestingController.expectOne(`${endpoint}/slack-integration/test`);
    expect(request.request.method).toBe('POST');
    request.flush({ success: true });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Slack connection test succeeded.');
    expect(fixture.nativeElement.textContent).toContain('Connected');
  });

  it('confirms removal of a configured Slack integration', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    createPage();
    flushInitialSettings({
      companyId: 'company-id',
      enabled: false,
      webhookConfigured: true,
      channelName: 'leave-notifications',
      connectionStatus: 'CONNECTED',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });

    const buttons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    const removeButton = Array.from(buttons).find((button) =>
      button.textContent?.includes('Remove integration'),
    ) as HTMLButtonElement;
    removeButton.click();
    fixture.detectChanges();

    const request = httpTestingController.expectOne(`${endpoint}/slack-integration`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);

    httpTestingController.expectOne(`${endpoint}/slack-integration`).flush({
      companyId: 'company-id',
      enabled: false,
      webhookConfigured: false,
      channelName: null,
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookConfigured: false,
      passwordResetChannelName: null,
      connectionStatus: 'NOT_CONFIGURED',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });
    fixture.detectChanges();

    expect(window.confirm).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('Slack integration removed.');
    expect(fixture.nativeElement.textContent).toContain('Not connected');
  });
});
