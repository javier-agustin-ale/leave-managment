import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_ENVIRONMENT_VARIABLE = 'SLACK_WEBHOOK_ENCRYPTION_KEY';

@Injectable()
export class SlackWebhookEncryptionService {
  constructor(private readonly configService: ConfigService) {}

  encrypt(webhookUrl: string, companyId: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.getKey(), iv);
    cipher.setAAD(Buffer.from(companyId, 'utf8'));

    const ciphertext = Buffer.concat([
      cipher.update(webhookUrl, 'utf8'),
      cipher.final(),
    ]);

    return [
      'v1',
      iv.toString('base64'),
      cipher.getAuthTag().toString('base64'),
      ciphertext.toString('base64'),
    ].join(':');
  }

  decrypt(encryptedWebhookUrl: string, companyId: string): string {
    const [version, ivValue, authTagValue, ciphertextValue, extra] =
      encryptedWebhookUrl.split(':');
    if (
      version !== 'v1' ||
      !ivValue ||
      !authTagValue ||
      !ciphertextValue ||
      extra !== undefined
    ) {
      throw new Error('Stored Slack webhook credential has an invalid format');
    }

    const iv = Buffer.from(ivValue, 'base64');
    const authTag = Buffer.from(authTagValue, 'base64');
    const ciphertext = Buffer.from(ciphertextValue, 'base64');
    if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
      throw new Error('Stored Slack webhook credential has an invalid format');
    }

    const key = this.getKey();
    try {
      const decipher = createDecipheriv(ALGORITHM, key, iv);
      decipher.setAAD(Buffer.from(companyId, 'utf8'));
      decipher.setAuthTag(authTag);
      return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new Error('Unable to decrypt Slack webhook credential');
    }
  }

  private getKey(): Buffer {
    const configuredKey = this.configService.getOrThrow<string>(
      KEY_ENVIRONMENT_VARIABLE,
    );
    if (!/^[\da-f]{64}$/i.test(configuredKey)) {
      throw new Error(
        `${KEY_ENVIRONMENT_VARIABLE} must contain 64 hexadecimal characters`,
      );
    }

    return Buffer.from(configuredKey, 'hex');
  }
}
