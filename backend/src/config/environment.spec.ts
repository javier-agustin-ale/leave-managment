import { describe, expect, it } from 'vitest';
import { validateEnvironment } from './environment.js';

describe('validateEnvironment', () => {
  it('accepts unset platform email configuration', () => {
    expect(validateEnvironment({ PORT: '3000' })).toMatchObject({
      PORT: '3000',
      RESEND_API_KEY: '',
      EMAIL_FROM_ADDRESS: '',
    });
  });

  it('accepts a configured platform Resend key and sender address', () => {
    expect(
      validateEnvironment({
        RESEND_API_KEY: 're_test_key',
        EMAIL_FROM_ADDRESS: 'notifications@example.com',
      }),
    ).toMatchObject({
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM_ADDRESS: 'notifications@example.com',
    });
  });

  it.each([
    [{ RESEND_API_KEY: 're_test_key' }],
    [{ EMAIL_FROM_ADDRESS: 'notifications@example.com' }],
  ])('rejects incomplete platform email configuration', (configuration) => {
    expect(() => validateEnvironment(configuration)).toThrow(
      'RESEND_API_KEY and EMAIL_FROM_ADDRESS must both be configured.',
    );
  });

  it('rejects an invalid sender address', () => {
    expect(() =>
      validateEnvironment({
        RESEND_API_KEY: 're_test_key',
        EMAIL_FROM_ADDRESS: 'invalid-address',
      }),
    ).toThrow('EMAIL_FROM_ADDRESS must be a valid email address.');
  });

  it('prevents SDK debug logging from exposing notification data', () => {
    expect(() => validateEnvironment({ RESEND_DEBUG: 'true' })).toThrow(
      'RESEND_DEBUG must be disabled to protect notification data.',
    );
  });
});
