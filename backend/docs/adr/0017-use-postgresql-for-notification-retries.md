# 0017. Use PostgreSQL for Notification Retries

- **Date:** 2026-12-14
- **Status:** Accepted
- **Scope:** Backend

## Context

Notification failures need bounded retries with backoff and duplicate prevention, without adding queue infrastructure to a personal project.

## Decision

Use the existing PostgreSQL delivery table as a durable retry queue. Enforce a unique key per company, leave request, recipient, channel, and event; claim due rows with conditional updates and leases; retry up to three attempts with exponential backoff; and poll from the existing NestJS process.

## Alternatives Considered

- **BullMQ with Redis:** Rejected because it adds a service and dependency for the current workload.
- **In-memory delayed retries:** Rejected because scheduled retries would be lost on process restart.

## Consequences

- **Positive:** Retry state survives restarts and concurrent NestJS instances cannot claim the same active row.
- **Negative / Trade-offs:** Polling adds periodic database queries; provider delivery remains at-least-once if a process crashes after provider acceptance but before recording success.
