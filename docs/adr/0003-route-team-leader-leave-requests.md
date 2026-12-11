# 0003. Route Team-Leader Leave Requests to a Parent or Administrator

- **Date:** 2026-12-11
- **Status:** Accepted
- **Scope:** Full-Stack

## Context

Team-leader accounts may have no assigned team leader, leaving their leave requests without a reviewer. Administrator accounts are technical workspace accounts and should not use employee leave self-service.

## Decision

- Use the existing `teamLeaderId` relationship as the reporting and approval hierarchy. An assigned parent team leader reviews the request; an unassigned top-level team leader's request is reviewed by an administrator.
- Provide administrators with a dedicated queue and review actions for top-level team-leader requests.
- Hide and guard employee leave self-service for administrator accounts in the frontend and backend. Staff who need leave self-service use a separate employee account.
- Require any assigned team leader to be active and have the `TEAM_LEADER` role; prevent users from assigning themselves.

## Alternatives Considered

- **Require every team leader to report to another team leader:** Rejected because it leaves no approver for a top-level leader.
- **Allow administrators to review every team-leader request:** Rejected because assigned parent leaders already provide a clear reporting path.
- **Hide administrator self-service only in the frontend:** Rejected because direct API calls would remain available.

## Consequences

- **Positive:** Every top-level team-leader request has an administrator fallback, while existing direct-report approvals continue to use their assigned leader.
- **Negative / Trade-offs:** Administrators need to monitor the top-level leader queue; unassigned employee requests remain outside this administrator fallback.
