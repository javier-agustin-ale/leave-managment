# 0013. Administer Company Slack Integrations Through Tenant-Scoped API

- **Date:** 2026-12-12
- **Status:** Accepted
- **Scope:** Backend

## Context

Company administrators need to configure, enable, verify, and remove their
company's Slack integration. The webhook credential must remain encrypted and
must never be exposed through the API. Company identity must not be selectable
by the client.

## Decision

Expose Slack integration management through an administrator-only controller.
Derive `companyId` exclusively from the authenticated user, validate webhook
URLs against Slack's Incoming Webhook format, and return only the existing safe
configuration projection. Test delivery uses the provider's connection-test
capability and records connected or failed status without requiring notifications
to be enabled.

## Alternatives Considered

- **Accept a company ID in the route or request body:** Rejected because it
  enables cross-tenant access attempts and duplicates authenticated context.
- **Return the webhook URL for frontend verification:** Rejected because it
  would disclose a live credential.

## Consequences

- **Positive:** Company isolation and credential confidentiality are enforced at
  the API boundary, while administrators can verify a webhook before enabling
  notifications.
- **Negative / Trade-offs:** The test endpoint sends a real Slack message, and
  test outcomes require a provider capability and persisted connection status.
