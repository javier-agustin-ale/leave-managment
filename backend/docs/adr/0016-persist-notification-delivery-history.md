# 0016. Persist Notification Delivery History

- **Date:** 2026-12-14
- **Status:** Accepted
- **Scope:** Backend

## Context

Administrators need an auditable view of notification outcomes scoped to their company, without provider credentials or sensitive provider responses.

## Decision

Persist one delivery record per channel invocation, beginning as `PENDING` and updating to `SENT` or `FAILED`. Store only allowlisted provider error codes, index company-scoped history queries, and expose paginated history to company administrators.

## Alternatives Considered

- **Log-only delivery outcomes:** Rejected because logs do not provide durable, queryable company history.
- **Store raw provider responses:** Rejected because responses may contain credentials or sensitive data.

## Consequences

- **Positive:** Delivery outcomes can be inspected with tenant-scoped pagination and safe failure details.
- **Negative / Trade-offs:** Each channel delivery adds a database write and a retained history row.
