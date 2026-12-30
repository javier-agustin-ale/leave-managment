import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlackIntegrationConfigurationService } from '../../slack-integration-configuration.service.js';
import type { NotificationMessage } from '../../notifications.types.js';
import { SlackNotificationProvider } from './slack-notification.provider.js';

describe('SlackNotificationProvider', () => {
  const companyId = 'company-id';
  const webhookUrl =
    'https://hooks.slack.com/services/T00000000/B00000000/secret-token';
  const passwordResetWebhookUrl =
    'https://hooks.slack.com/services/T00000000/B00000000/password-reset-token';
  const getWebhookUrlForDelivery = vi.fn();
  const getWebhookUrlForTesting = vi.fn();
  const getPasswordResetWebhookUrlForDelivery = vi.fn();
  const getPasswordResetWebhookUrlForTesting = vi.fn();
  const fetchMock = vi.fn();
  let provider: SlackNotificationProvider;

  const message: NotificationMessage = {
    companyId,
    recipient: 'employee@example.com',
    subject: 'Leave request approved',
    text: 'Alice <team> & leave request was approved.',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    getWebhookUrlForDelivery.mockResolvedValue(webhookUrl);
    getWebhookUrlForTesting.mockResolvedValue(webhookUrl);
    getPasswordResetWebhookUrlForDelivery.mockResolvedValue(
      passwordResetWebhookUrl,
    );
    getPasswordResetWebhookUrlForTesting.mockResolvedValue(
      passwordResetWebhookUrl,
    );
    fetchMock.mockResolvedValue(createResponse(200, 'ok'));
    provider = new SlackNotificationProvider({
      getWebhookUrlForDelivery,
      getWebhookUrlForTesting,
      getPasswordResetWebhookUrlForDelivery,
      getPasswordResetWebhookUrlForTesting,
    } as unknown as SlackIntegrationConfigurationService);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts a formatted Block Kit message to the company webhook', async () => {
    await expect(provider.send(message)).resolves.toEqual({ success: true });

    expect(getWebhookUrlForDelivery).toHaveBeenCalledExactlyOnceWith(companyId);
    const [requestUrl, requestInit] = fetchMock.mock.calls[0] ?? [];
    expect(requestUrl).toBe(webhookUrl);
    expect(requestInit).toMatchObject({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      redirect: 'error',
    });
    expect(requestInit.signal).toBeInstanceOf(AbortSignal);

    const payload = JSON.parse(String(requestInit.body)) as {
      text: string;
      blocks: Array<{
        type: string;
        text: { type: string; text: string };
      }>;
    };
    expect(payload.text).toBe(
      'Leave request approved\nAlice <team> & leave request was approved.',
    );
    expect(payload.blocks).toEqual([
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: 'Leave request approved',
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: 'Alice &lt;team&gt; &amp; leave request was approved.',
        },
      },
    ]);
  });

  it('sends a test message using the configured URL without requiring enablement', async () => {
    await expect(provider.testConnection(companyId)).resolves.toEqual({
      success: true,
    });

    expect(getWebhookUrlForTesting).toHaveBeenCalledExactlyOnceWith(companyId);
    expect(getWebhookUrlForDelivery).not.toHaveBeenCalled();
    const payload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      text: string;
      blocks: Array<{ type: string; text?: { text: string } }>;
    };
    expect(payload.text).toContain('TimeOff Slack integration test');
    expect(payload.text).toContain(
      'This is a test notification. The Slack integration is configured correctly.',
    );
    expect(JSON.stringify(payload)).not.toContain(webhookUrl);
  });

  it('routes password reset notifications through the separate company webhook', async () => {
    await expect(
      provider.sendPasswordResetRequest({
        ...message,
        subject: 'Password reset requested',
      }),
    ).resolves.toEqual({ success: true });

    expect(
      getPasswordResetWebhookUrlForDelivery,
    ).toHaveBeenCalledExactlyOnceWith(companyId);
    expect(getWebhookUrlForDelivery).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(passwordResetWebhookUrl);
  });

  it('tests the separate password reset webhook', async () => {
    await expect(
      provider.testPasswordResetConnection(companyId),
    ).resolves.toEqual({ success: true });

    expect(
      getPasswordResetWebhookUrlForTesting,
    ).toHaveBeenCalledExactlyOnceWith(companyId);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(passwordResetWebhookUrl);
  });

  it('returns a safe failure when no test webhook is configured', async () => {
    getWebhookUrlForTesting.mockResolvedValue(null);

    await expect(provider.testConnection(companyId)).resolves.toEqual({
      success: false,
      code: 'not_configured',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renders notification links as Block Kit buttons', async () => {
    await provider.send({
      ...message,
      links: [
        {
          label: 'View request in TimeOff',
          url: 'https://timeoff.example.test/team-approvals?requestId=request-1',
        },
      ],
    });

    const payload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      text: string;
      blocks: Array<Record<string, unknown>>;
    };
    expect(payload.text).toContain(
      'View request in TimeOff: https://timeoff.example.test/team-approvals?requestId=request-1',
    );
    expect(payload.blocks.at(-1)).toEqual({
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: {
            type: 'plain_text',
            text: 'View request in TimeOff',
            emoji: true,
          },
          url: 'https://timeoff.example.test/team-approvals?requestId=request-1',
        },
      ],
    });
  });

  it.each([
    [500, 'internal error', 'http_error'],
    [200, 'not ok', 'invalid_response'],
    [204, '', 'invalid_response'],
  ] as const)(
    'returns a safe failure result for HTTP %s with an invalid webhook response',
    async (status, body, code) => {
      fetchMock.mockResolvedValue(createResponse(status, body));

      const result = await provider.send(message);

      expect(result).toEqual({ success: false, code });
      expect(JSON.stringify(result)).not.toContain(webhookUrl);
    },
  );

  it('returns a timeout result without leaking transport errors', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error(webhookUrl), { name: 'TimeoutError' }),
    );

    const result = await provider.send(message);

    expect(result).toEqual({ success: false, code: 'request_timeout' });
    expect(JSON.stringify(result)).not.toContain(webhookUrl);
  });

  it('returns a generic transport failure without leaking the webhook URL', async () => {
    fetchMock.mockRejectedValue(new Error(`Request failed for ${webhookUrl}`));

    const result = await provider.send(message);

    expect(result).toEqual({ success: false, code: 'transport_error' });
    expect(JSON.stringify(result)).not.toContain(webhookUrl);
  });

  it('does not make a request when no configured company webhook is available', async () => {
    getWebhookUrlForDelivery.mockResolvedValue(null);

    await expect(provider.send(message)).resolves.toEqual({
      success: false,
      code: 'not_configured',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a configuration failure without exposing underlying errors', async () => {
    getWebhookUrlForDelivery.mockRejectedValue(new Error(webhookUrl));

    const result = await provider.send(message);

    expect(result).toEqual({ success: false, code: 'configuration_error' });
    expect(JSON.stringify(result)).not.toContain(webhookUrl);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects missing company context and oversized messages before posting', async () => {
    await expect(provider.send({ ...message, companyId: '' })).resolves.toEqual(
      {
        success: false,
        code: 'missing_company_context',
      },
    );
    await expect(
      provider.send({ ...message, text: 'x'.repeat(30_001) }),
    ).resolves.toEqual({ success: false, code: 'invalid_message' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects unsupported or credential-bearing notification links', async () => {
    await expect(
      provider.send({
        ...message,
        links: [{ label: 'View request', url: 'javascript:alert(1)' }],
      }),
    ).resolves.toEqual({ success: false, code: 'invalid_message' });
    await expect(
      provider.send({
        ...message,
        links: [
          {
            label: 'View request',
            url: 'https://user:password@timeoff.example.test/request',
          },
        ],
      }),
    ).resolves.toEqual({ success: false, code: 'invalid_message' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('splits long notification text across valid Block Kit section lengths', async () => {
    await provider.send({ ...message, text: 'x'.repeat(3_001) });

    const payload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      blocks: Array<{ type: string; text?: { text: string } }>;
    };
    const sections = payload.blocks.filter((block) => block.type === 'section');
    expect(sections).toHaveLength(2);
    expect(
      sections.every((section) => (section.text?.text.length ?? 0) <= 3_000),
    ).toBe(true);
  });
});

function createResponse(status: number, body: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}
