# 0005. Use Nager.Date for Public Holidays

- **Date:** 2026-12-09
- **Status:** Accepted
- **Scope:** Backend

## Context

Company leave requests must exclude national public holidays from working-day calculations, and administrators need to configure the company's country.

## Decision

Persist one company country in a singleton `CompanySettings` record and retrieve country and national holiday data from the Nager.Date v3 API. Cache country and country-year holiday responses in memory and use the configured country when calculating leave-request working days.

## Alternatives Considered

- **Maintain holiday data locally:** Rejected because it requires ongoing country-specific maintenance.
- **Use an external library with bundled calendars:** Rejected because its holiday data and country coverage would require separate update and maintenance processes.

## Consequences

- **Positive:** Administrators can select a supported country, and leave-day calculations exclude its national holidays.
- **Negative / Trade-offs:** Nager.Date availability is required for uncached lookups, and in-memory caches are local to each backend process.
