# 0010. Publish Leave Request Domain Events

- **Date:** 2026-12-12
- **Status:** Accepted
- **Scope:** Backend

## Context

Leave-request notifications need lifecycle changes without coupling request business logic to email or Slack providers. The backend had no event infrastructure.

## Decision

Use NestJS Event Emitter to publish created, approved, and rejected events after the corresponding database operations succeed. Event payloads contain the company ID and leave-request ID so handlers can safely load tenant-scoped data.

## Alternatives Considered

- **Send notifications from the leave-request service:** Rejected because it couples business logic to delivery channels.
- **Persist events in a transactional outbox:** Deferred because this change establishes in-process event handling, not durable delivery or retry behavior.

## Consequences

- **Positive:** Event handlers can be added independently and receive the tenant context needed for scoped reads.
- **Negative / Trade-offs:** In-process events are not durable across process failures; an outbox may be needed for reliable asynchronous delivery.
