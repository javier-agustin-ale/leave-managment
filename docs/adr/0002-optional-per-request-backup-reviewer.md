# 0002. Optional Per-Request Backup Reviewer

- **Date:** 2026-12-10
- **Status:** Accepted
- **Scope:** Full-Stack

## Context

Leave requests currently depend on one administrator-assigned team leader, which can delay a decision when that leader is unavailable. Employees need an optional way to select another reviewer for an individual request, and the final decision must identify its author.

## Decision

Keep the administrator-assigned team leader as the primary reviewer. Allow an employee to optionally select a different active team leader for each request. Either reviewer may decide while the request is pending; persist the first decision atomically and store the deciding user separately from the reviewer comment. Show the reviewer’s name and comment in the employee’s request history.

## Alternatives Considered

- **Administrator assigns a standing second leader:** Rejected because employees need to select coverage for individual requests.
- **Allow both leaders to decide independently or overwrite decisions:** Rejected because a request must have one final decision and one attributable reviewer.

## Consequences

- **Positive:** Provides flexible coverage and reliable decision attribution without changing primary team assignments.
- **Negative / Trade-offs:** Adds request-level reviewer data, an eligible-reviewer API, and a migration; employees must select a backup on each request when needed.
