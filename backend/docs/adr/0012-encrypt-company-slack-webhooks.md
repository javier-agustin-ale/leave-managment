# 0012. Encrypt Company Slack Webhooks

- **Date:** 2026-12-12
- **Status:** Accepted
- **Scope:** Backend

## Context

Each company needs an isolated Slack integration, including an incoming webhook
URL. Existing holiday settings are returned by an API, so storing credentials
there risks accidental disclosure. This supersedes the Slack configuration
portion of ADR 0011; email settings remain in company notification settings.

## Decision

Store Slack integration data in a separate one-to-one `CompanySlackIntegration` model keyed by `companyId`. Encrypt webhook URLs with AES-256-GCM, using a 32-byte hexadecimal key from `SLACK_WEBHOOK_ENCRYPTION_KEY` and the company ID as authenticated data. Return only an explicit safe configuration projection; expose decrypted URLs only to backend delivery code.

## Alternatives Considered

- **Store webhook URLs in plaintext:** Rejected because database access would reveal active credentials.
- **Add credentials to `CompanySettings`:** Rejected because existing settings responses serialize that model.

## Consequences

- **Positive:** Credentials are encrypted in PostgreSQL, authenticated to their company, and excluded from public configuration results.
- **Negative / Trade-offs:** Key distribution and backup are operational requirements; key rotation requires re-encrypting stored webhook URLs.
