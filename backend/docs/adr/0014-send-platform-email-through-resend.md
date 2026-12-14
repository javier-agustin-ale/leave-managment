# 0014. Send Platform Email Through Resend

- **Date:** 2026-12-12
- **Status:** Accepted
- **Scope:** Backend

## Context

The email notification provider must deliver messages through Resend without
storing provider credentials in company records or exposing them to the
frontend. Company-specific notification preferences remain independent of
provider credentials.

## Decision

Use the official Resend Node.js SDK from the existing email notification
provider. Read `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS` from backend environment
configuration, validate them as a pair, and apply a bounded request timeout.
Do not enable SDK debug logging for notification requests.

## Alternatives Considered

- **Store a Resend API key per company:** Rejected because credentials are
  initially platform-level configuration.
- **Call Resend with hand-written HTTP requests:** Rejected in favor of the
  official SDK and its typed API.

## Consequences

- **Positive:** Email delivery shares a single platform integration while
  existing company and user preferences continue to control whether messages
  are sent.
- **Negative / Trade-offs:** All companies share the configured sender and
  provider account; separate company credentials or sender domains would
  require a later design change.
