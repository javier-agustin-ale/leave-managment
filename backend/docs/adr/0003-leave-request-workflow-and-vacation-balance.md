# 0003. Leave Request Workflow and Vacation Balance

- **Date:** 2026-12-03
- **Status:** Accepted
- **Scope:** Backend

## Context

The leave-management backend needs consistent rules for calculating vacation availability, preventing conflicting requests, and routing decisions to the correct team leader. These rules must support employee self-service and avoid counting unapproved vacation as available.

## Decision

- Count working days inclusively using UTC calendar dates, excluding Saturdays, Sundays, and the company's national and selected-region public holidays.
- Reject requests whose end precedes their start, contain no working days, or overlap another pending or approved request from the same user.
- Calculate annual vacation balance from requests whose start date falls within the current UTC calendar year. Approved vacation days count as used; pending vacation days are reserved. Available days equal the allowance minus both totals.
- Let employees create and view their own requests and cancel only their own pending requests.
- Restrict approvals and rejections to team leaders reviewing pending requests from their assigned team members.

## Alternatives Considered

- **Count calendar days or ignore public holidays:** Rejected because working-day balances should exclude national holidays as well as weekends.
- **Exclude pending requests from the balance calculation:** Rejected because multiple outstanding requests could exceed the annual allowance.
- **Allow users to review their own requests or any leader to review any request:** Rejected in favor of team-leader ownership checks.

## Consequences

- **Positive:** Request conflicts, vacation availability, and approval ownership follow consistent rules across endpoints.
- **Negative / Trade-offs:** Holiday lookups depend on Nager.Date availability, and year attribution for a leave request balance uses its start date.
