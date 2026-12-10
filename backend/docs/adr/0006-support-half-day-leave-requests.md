# 0006. Support Half-Day Leave Requests

- **Date:** 2026-12-10
- **Status:** Accepted
- **Scope:** Backend

## Context

Employees need to request leave beginning in the afternoon, ending after the morning, or using either half of a single date. Requests may use both partial boundaries, and all leave types must support this while vacation remains the only type charged against annual allowance.

## Decision

- Add optional `startAfternoon` and `endMorning` request fields. Omitted values default to `false`; a single-date request may select at most one.
- Calculate partial usage only on working dates. Weekends and public holidays remain excluded.
- Store `workingDays` as a Prisma `Float` so whole and half days are represented, and retain prior whole-number values through the migration.
- Apply vacation-balance checks to the resulting fractional amount; other leave types do not consume vacation allowance.

## Alternatives Considered

- **Keep whole-day accounting and store a separate half-day marker:** Rejected because balances, approvals, and availability summaries need a consistent numeric leave amount.
- **Reject half-day selections on weekends or public holidays:** Rejected to preserve the existing rule that those dates contribute no leave.

## Consequences

- **Positive:** Half-day requests use the same overlap and approval workflow and are reflected consistently in balances.
- **Negative / Trade-offs:** Consumers must support fractional `workingDays`; the request-form controls remain deferred until a user-provided mockup is available.
