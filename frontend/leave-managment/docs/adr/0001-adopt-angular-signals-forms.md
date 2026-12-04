# 0001. Adopt Angular Signals Forms

- **Date:** 2026-12-04
- **Status:** Accepted
- **Scope:** Frontend

## Context

The application needs typed form state and validation in its Angular frontend. Signals Forms was explicitly selected in place of Reactive Forms and is available in the current Angular version.

## Decision

Use Angular Signals Forms for frontend forms, including field state and validation.

## Alternatives Considered

- **Reactive Forms:** Not selected because Signals Forms was explicitly requested.
- **Template-driven forms:** Not selected because Signals Forms better matches the application's signal-based state model.

## Consequences

- **Positive:** Form state and validation integrate directly with Angular Signals and avoid a separate reactive-forms model.
- **Negative / Trade-offs:** Signals Forms has a newer API and less established ecosystem guidance than Reactive Forms.
