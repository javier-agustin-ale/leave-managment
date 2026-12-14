# 0011. Persist Notification Channel Preferences

- **Date:** 2026-12-12
- **Status:** Accepted
- **Scope:** Backend

## Context

Notification delivery must respect both company-level channel enablement and recipient-level preferences. Slack notifications target a company channel, while email targets the recipient's account email. No such configuration existed.

## Decision

Persist company email/Slack switches and the company Slack channel separately from holiday settings. Persist optional per-user email/Slack preferences; absent preferences default to enabled, while company channels default to disabled. The orchestration service combines both policies before dispatch.

## Alternatives Considered

- **Application configuration only:** Cannot represent per-company or per-recipient choices.
- **Reuse holiday settings:** Couples notification configuration to unrelated regional settings.

## Consequences

- **Positive:** Channel policy is tenant- and recipient-aware without coupling event handlers to delivery providers.
- **Negative / Trade-offs:** Settings-management endpoints are not included; notification channels remain disabled until configured.
