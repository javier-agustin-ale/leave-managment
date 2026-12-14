# 0008. Add Provider-Based Notifications

- **Date:** 2026-12-12
- **Status:** Accepted
- **Scope:** Backend

## Context

TimeOff needs a foundation for multiple notification channels without coupling leave-request business logic to channel implementations. External delivery integrations are outside the scope of this change.

## Decision

Add a dedicated NestJS Notifications module with a shared provider interface, a channel-neutral message type, and registered Email and Slack providers. The service dispatches messages by channel; provider implementations report that delivery is not implemented until integrations are added.

## Alternatives Considered

- **Send directly from leave-request services:** Rejected because it couples business logic to transport details.
- **Implement external APIs immediately:** Rejected because this foundation does not include credentials, configuration, or delivery requirements.

## Consequences

- **Positive:** New channels can be registered without changing leave-request business logic, and each provider can be implemented independently.
- **Negative / Trade-offs:** Providers are placeholders and sending currently fails explicitly; adding a provider requires registering it in the module.
