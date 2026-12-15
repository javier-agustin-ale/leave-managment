# 0018. Calculate Company Analytics from Approved Leave

- **Date:** 2026-12-15
- **Status:** Superseded by ADR 0019
- **Scope:** Backend

## Context

Company Analytics needs monthly and yearly employee-day metrics, but leave requests store only a request-level `workingDays` total. Analytics must remain administrator-only, tenant-scoped, include deactivated employees' history, and follow existing weekend, public-holiday, and half-day rules.

## Decision

Provide a dedicated administrator-only analytics endpoint. Scope every leave-request query to the authenticated user's company and `APPROVED` status. Recalculate monthly allocations by intersecting request dates with each report month and calling the existing working-day utility with the company's holiday calendar and the request's half-day boundaries. Include all Prisma `LeaveType` values, including historical categories, and return zero-filled months and categories.

## Alternatives Considered

- **Use request-level `workingDays` for monthly analytics:** Rejected because a request may cross month or year boundaries and has no persisted monthly allocations.
- **Persist monthly allocations and historical holiday snapshots:** Deferred because V1 can derive allocations without a schema migration; exact historical reproducibility remains a known limitation.

## Consequences

- **Positive:** Analytics follows the existing leave-day calculation rules, remains tenant-isolated, and includes historical requests from deactivated employees.
- **Negative / Trade-offs:** Recalculated history uses current holiday settings and may differ from the original request calculation; each report recalculates allocations at query time.
