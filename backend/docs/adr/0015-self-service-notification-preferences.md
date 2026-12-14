# 0015. Keep User Notification Preferences Self-Service

- **Date:** 2026-12-14
- **Status:** Accepted
- **Scope:** Backend

## Context

Users need to control their own notification preferences, while company
administrators control the integrations available to their company. Slack
notifications currently go to a shared company channel, so an individual
Slack preference cannot be honored. Leave request notifications have no
documented mandatory transactional or security-delivery policy.

This decision supersedes the per-user Slack preference described in ADR 0011.

## Decision

Expose authenticated read/update endpoints for the current user's email
preference only. Combine that preference with the company's email integration
setting before delivery. Keep Slack delivery company-managed, remove its
per-user preference, and do not allow preference requests to identify another
user.

## Alternatives Considered

- **Per-user Slack preference:** Rejected because shared-channel delivery
  cannot honor an individual user's choice.
- **Administrator-managed user preferences:** Rejected because users should
  control their own choices independently.

## Consequences

- **Positive:** Email preferences are isolated to the authenticated user and
  remain subject to company integration availability.
- **Negative / Trade-offs:** Users cannot opt out of Slack messages sent to
  their company's shared channel; that channel remains an administrator
  responsibility.
