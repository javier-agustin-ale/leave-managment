# 21. Administer Password Resets with Separate Slack Routing

- **Date:** 2026-12-27
- **Status:** Accepted
- **Scope:** Backend

## Context

Employees and team leaders need a recovery path that does not reveal whether an account exists. Administrators must review requests and issue a temporary password that requires a change at the next sign-in. Reset notifications must not be sent to the leave-request Slack channel.

## Decision

Persist one pending reset request per user, return a generic public request response, and let company administrators generate a one-time random temporary password. Mark the user to change it on login. Store an independently encrypted Slack webhook and channel label for reset notifications, and reject configuration that identifies the leave-request channel.

## Alternatives Considered

- **Self-service email reset links:** Rejected because recovery email delivery is not part of the current workflow.
- **Reuse the leave-request Slack webhook:** Rejected because reset notifications must go to a separate channel.

## Consequences

- **Positive:** Administrators control issuance, passwords are never sent by the application, and reset alerts are isolated from leave notifications.
- **Negative / Trade-offs:** Administrators must securely share temporary passwords, and a separate Slack webhook must be configured.
