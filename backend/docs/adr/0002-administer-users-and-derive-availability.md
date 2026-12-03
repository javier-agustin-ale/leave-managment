# 0002. Administer Users and Derive Availability

- **Date:** 2026-12-03
- **Status:** Accepted
- **Scope:** Backend

## Context

Administrators need to manage user accounts and view company-wide availability. Passwords must remain private, and deactivated users must not lose their leave history or relational references.

## Decision

Provide administrator-only user creation, listing, updates, deactivation, and availability endpoints. Hash new passwords with bcrypt and explicitly select response fields that exclude passwords. Deactivate accounts by setting `isActive` to `false` rather than deleting records. Derive presence for the requested date range from overlapping `APPROVED` leave requests: users with an overlap are `ABSENT`; other active users are `PRESENT`. Support optional status and team-leader filters.

## Alternatives Considered

- **Hard-delete deactivated users:** Rejected to preserve account references and leave history.
- **Store presence status on each user:** Rejected because availability depends on approved leave and the requested date range, so it is derived at query time.

## Consequences

- **Positive:** Account management is restricted to administrators, passwords are excluded from user responses, and availability reflects current approved leave data.
- **Negative / Trade-offs:** Availability queries must evaluate leave overlaps at request time, and deactivated accounts remain in the database.
