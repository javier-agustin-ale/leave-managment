import { isEmail } from 'class-validator';

export function validateEnvironment(
  configuration: Record<string, unknown>,
): Record<string, unknown> {
  const resendApiKey =
    typeof configuration.RESEND_API_KEY === 'string'
      ? configuration.RESEND_API_KEY.trim()
      : '';
  const emailFromAddress =
    typeof configuration.EMAIL_FROM_ADDRESS === 'string'
      ? configuration.EMAIL_FROM_ADDRESS.trim()
      : '';

  if (Boolean(resendApiKey) !== Boolean(emailFromAddress)) {
    throw new Error(
      'RESEND_API_KEY and EMAIL_FROM_ADDRESS must both be configured.',
    );
  }
  if (emailFromAddress && !isEmail(emailFromAddress)) {
    throw new Error('EMAIL_FROM_ADDRESS must be a valid email address.');
  }
  if (configuration.RESEND_DEBUG === 'true') {
    throw new Error(
      'RESEND_DEBUG must be disabled to protect notification data.',
    );
  }

  return {
    ...configuration,
    RESEND_API_KEY: resendApiKey,
    EMAIL_FROM_ADDRESS: emailFromAddress,
  };
}
