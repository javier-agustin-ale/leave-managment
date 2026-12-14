import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationMessage } from '../../notifications.types.js';
import { EmailNotificationProvider } from './email-notification.provider.js';

describe('EmailNotificationProvider', () => {
  const apiKey = 're_test_api_key';
  const fromAddress = 'notifications@example.com';
  const fetchMock = vi.fn();
  let provider: EmailNotificationProvider;

  const message: NotificationMessage = {
    companyId: 'company-id',
    recipient: 'employee@example.com',
    subject: 'Leave request approved',
    text: 'Your leave request was approved.',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(createResponse(200, { id: 'email-id' }));
    provider = new EmailNotificationProvider(
      new ConfigService({
        RESEND_API_KEY: apiKey,
        EMAIL_FROM_ADDRESS: fromAddress,
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends email using the platform credentials and configured sender', async () => {
    await expect(provider.send(message)).resolves.toEqual({ success: true });

    const [requestUrl, requestInit] = fetchMock.mock.calls[0] ?? [];
    expect(requestUrl).toBe('https://api.resend.com/emails');
    expect(requestInit.method).toBe('POST');
    expect(new Headers(requestInit.headers).get('authorization')).toBe(
      `Bearer ${apiKey}`,
    );
    expect(requestInit.signal).toBeInstanceOf(AbortSignal);
    const payload = JSON.parse(String(requestInit.body)) as Record<
      string,
      unknown
    >;
    expect(payload).toEqual({
      from: fromAddress,
      to: message.recipient,
      subject: message.subject,
      text: message.text,
    });
  });

  it('exposes the configured sender address without exposing the API key', () => {
    expect(provider.getSenderAddress()).toBe(fromAddress);
    expect(
      JSON.stringify({ senderAddress: provider.getSenderAddress() }),
    ).not.toContain(apiKey);
  });

  it('returns no sender address when email credentials are not configured', () => {
    provider = new EmailNotificationProvider(new ConfigService({}));

    expect(provider.getSenderAddress()).toBeNull();
  });

  it('includes notification links in the plain-text email', async () => {
    await provider.send({
      ...message,
      links: [
        {
          label: 'View request',
          url: 'https://timeoff.example.test/request/123',
        },
      ],
    });

    const payload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      text: string;
    };
    expect(payload.text).toBe(
      'Your leave request was approved.\n\nView request: https://timeoff.example.test/request/123',
    );
  });

  it('sends HTML together with its plain-text alternative', async () => {
    const html = '<p>Your request is approved.</p>';
    await provider.send({ ...message, html });

    const payload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      html: string;
      text: string;
    };
    expect(payload).toMatchObject({
      from: fromAddress,
      to: message.recipient,
      subject: message.subject,
      html,
      text: message.text,
    });
  });

  it('returns not configured when platform credentials are absent', async () => {
    provider = new EmailNotificationProvider(new ConfigService({}));

    await expect(provider.send(message)).resolves.toEqual({
      success: false,
      code: 'not_configured',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns safe failures for API errors and invalid responses', async () => {
    fetchMock.mockResolvedValueOnce(
      createResponse(401, { message: 'invalid api key', statusCode: 401 }),
    );
    await expect(provider.send(message)).resolves.toEqual({
      success: false,
      code: 'http_error',
    });

    fetchMock.mockResolvedValueOnce(createResponse(200, {}));
    await expect(provider.send(message)).resolves.toEqual({
      success: false,
      code: 'invalid_response',
    });
  });

  it('classifies timeout and transport failures without exposing errors', async () => {
    const controller = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
    fetchMock.mockImplementationOnce((_url, requestInit) => {
      controller.abort(new DOMException('Timed out', 'TimeoutError'));
      return Promise.reject(requestInit.signal.reason);
    });
    await expect(provider.send(message)).resolves.toEqual({
      success: false,
      code: 'request_timeout',
    });
    vi.restoreAllMocks();

    fetchMock.mockRejectedValueOnce(new Error(`${apiKey} ${message.text}`));
    const result = await provider.send(message);

    expect(result).toEqual({ success: false, code: 'transport_error' });
    expect(JSON.stringify(result)).not.toContain(apiKey);
    expect(JSON.stringify(result)).not.toContain(message.text);
  });

  it('rejects malformed notification input without calling Resend', async () => {
    await expect(
      provider.send({ ...message, recipient: 'invalid-recipient' }),
    ).resolves.toEqual({ success: false, code: 'invalid_message' });
    await expect(provider.send({ ...message, subject: ' ' })).resolves.toEqual({
      success: false,
      code: 'invalid_message',
    });
    await expect(
      provider.send({
        ...message,
        links: [{ label: 'Bad link', url: 'javascript:alert(1)' }],
      }),
    ).resolves.toEqual({ success: false, code: 'invalid_message' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

function createResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
