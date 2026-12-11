# 0007. Annual Leave Entitlement Accounting

- **Date:** 2026-12-11
- **Status:** Accepted
- **Scope:** Backend

## Context

The application needs annual limits for Child Sick, Educational Leave, and Family Care, with Child Sick capacity based on each user's number of children. Requests can span calendar years, use half-days, and are calculated using the company's configured public holidays. Existing Personal requests must remain readable after Personal is removed from new requests.

## Decision

- Add Child Sick, Educational Leave, and Family Care leave types with fixed product allowances of 15 days per child, 5 days, and 10 days per year respectively. Administrators manage each user's non-negative child count; its default is zero.
- Count approved and pending requests against each year's allowance. Continue treating sick leave as unlimited and retain the existing vacation allowance behavior.
- Persist each new entitlement request's calculated working-day usage by calendar year. Use the existing weekend, public-holiday, and half-day rules when calculating that usage.
- Retain Personal in the database enum and read models for historical requests, but exclude it from the create-request DTO.

## Alternatives Considered

- **Derive entitlements from each employee's state:** Rejected for this scope because the selected policy uses fixed product amounts and the application has no employee-level region data.
- **Recalculate annual usage from request dates on every balance lookup:** Rejected because later changes to the company's holiday calendar could alter historical balances.

## Consequences

- **Positive:** Annual limits remain accurate for cross-year requests and stable across later holiday-calendar changes; historical Personal requests remain intact.
- **Negative / Trade-offs:** Annual usage records add a small related table, and the fixed Educational Leave policy does not reflect state-specific legal variation.
