# 0019. Store Daily Leave Usage for Analytics

- **Date:** 2026-12-15
- **Status:** Accepted
- **Scope:** Backend

## Context

Analytics must report exact employee-days by month, including partial current-year periods, without contacting the holiday provider when an Administrator opens the dashboard. Leave requests store one total, and historical holiday settings were not snapshotted.

## Decision

Persist per-request daily employee-day allocations using the existing working-day calculator when requests are created. Aggregate these rows for approved, tenant-scoped analytics. Backfill existing requests once using current company holiday settings and a historical holiday source; include pending requests so later approvals already have allocations. Keep the provider for calculating new requests, but not for report reads.

## Alternatives Considered

- **Persist only monthly totals:** Rejected because current-year reporting and year comparison stop at equivalent dates; monthly totals cannot exclude days later in the current month.
- **Recalculate all requests on each report:** Rejected because it depends on an external provider and current settings can change historical results.
- **Use request-level `workingDays`:** Rejected because a total cannot be split exactly across dates, months, or equivalent partial-year periods.

## Consequences

- **Positive:** Report reads use internal data, preserve date-level cutoffs, and remain independent of live holiday-provider availability.
- **Negative / Trade-offs:** Daily rows increase database storage. Backfilled values use current settings because original holiday settings were not recorded; the one-time backfill still requires historical holiday data.
