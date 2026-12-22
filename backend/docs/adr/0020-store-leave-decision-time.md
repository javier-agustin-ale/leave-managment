# 20. Store Leave Decision Time

- **Date:** 2026-12-22
- **Status:** Accepted
- **Scope:** Backend

## Context

The personal leave calendar needs the date an approved request was decided. The request already stores its reviewer identity and comment, but `updatedAt` is not an explicit decision timestamp and may change for other updates.

## Decision

Add a nullable `reviewedAt` timestamp to leave requests and set it when a pending request is approved or rejected. Existing requests keep a null value because their exact decision time cannot be recovered reliably. This records the latest decision, not a full decision history.

## Alternatives Considered

- **Use `updatedAt`:** It does not explicitly identify when the decision occurred.
- **Add a decision-history table:** Unnecessary for displaying the current decision on the personal calendar.

## Consequences

- **Positive:** New reviewed requests have an explicit, reliable decision date.
- **Negative / Trade-offs:** Historical requests do not receive a decision date, and changes remain a latest-state record rather than a full audit trail.
