import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { SlackWebhookEncryptionService } from './slack-webhook-encryption.service.js';

describe('SlackWebhookEncryptionService', () => {
  const companyId = 'company-id';
  const webhookUrl =
    'https://hooks.slack.com/services/T00000000/B00000000/secret-token';
  const key = 'a'.repeat(64);

  it('encrypts credentials at rest and decrypts them only for the owning company', () => {
    const service = new SlackWebhookEncryptionService(
      new ConfigService({ SLACK_WEBHOOK_ENCRYPTION_KEY: key }),
    );

    const encrypted = service.encrypt(webhookUrl, companyId);

    expect(encrypted).not.toContain(webhookUrl);
    expect(service.decrypt(encrypted, companyId)).toBe(webhookUrl);
    expect(() => service.decrypt(encrypted, 'another-company')).toThrow(
      'Unable to decrypt Slack webhook credential',
    );
  });

  it('requires a 256-bit hexadecimal encryption key without echoing its value', () => {
    const service = new SlackWebhookEncryptionService(
      new ConfigService({
        SLACK_WEBHOOK_ENCRYPTION_KEY: 'invalid-key',
      }),
    );

    expect(() => service.encrypt(webhookUrl, companyId)).toThrow(
      'SLACK_WEBHOOK_ENCRYPTION_KEY must contain 64 hexadecimal characters',
    );
  });
});
