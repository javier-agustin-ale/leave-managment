# 0005. Use Nager.Date for Public Holidays

- **Date:** 2026-12-09
- **Status:** Accepted
- **Scope:** Backend

## Context

Company leave requests must exclude national and, where available, regional public holidays from working-day calculations. Administrators need to configure the company's country and region.

## Decision

Persist one company country and optional region in a singleton `CompanySettings` record. Retrieve country and holiday data from the Nager.Date v4 API, offering named German states and deriving other region codes from returned subdivision data where available. Cache API and country-region-year holiday responses in memory, and use the configured location when calculating leave-request working days. Map v4 holiday names into the backend response shape, using the English name when a local name is unavailable.

## Alternatives Considered

- **Maintain holiday data locally:** Rejected because it requires ongoing country-specific maintenance.
- **Use an external library with bundled calendars:** Rejected because its holiday data and country coverage would require separate update and maintenance processes.

## Consequences

- **Positive:** Administrators can select a supported country and (when available) region, and leave-day calculations exclude applicable national and regional holidays for all employees.
- **Negative / Trade-offs:** Nager.Date availability is required for uncached lookups, and in-memory caches are local to each backend process.
