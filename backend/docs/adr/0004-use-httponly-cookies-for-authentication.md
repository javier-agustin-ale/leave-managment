# 0004. Use HttpOnly Cookies for Authentication

- **Date:** 2026-12-06
- **Status:** Accepted
- **Scope:** Backend

## Context

The Angular application currently needs an authentication flow that does not expose access tokens to JavaScript. The backend must support browser session hydration through `/auth/me` while continuing to validate active users against the database.

## Decision

Store the eight-hour JWT in an `HttpOnly`, `SameSite=Lax` session `access_token` cookie, with `Secure` enabled in production. Read browser JWTs from that cookie, clear it through `POST /auth/logout`, and return only the public user profile from login and `/auth/me`. Also accept JWTs from the Authorization Bearer header for API clients, and document the supported schemes in Swagger. Use credentialed CORS and strict trusted-Origin validation for state-changing requests, using the configured Angular origin.

## Alternatives Considered

- **Return JWTs for browser storage:** Rejected because JavaScript-accessible storage exposes tokens to script injection.
- **Server-side sessions:** Rejected to preserve the existing JWT-based authentication model and avoid introducing session persistence in this refactor.

## Consequences

- **Positive:** Access tokens are not exposed in login JSON or browser JavaScript, and `/auth/me` provides a fresh profile for client hydration.
- **Negative / Trade-offs:** Browser requests must include credentials; Origin validation requires synchronized frontend-origin configuration and applies to browser requests that send the Origin header. Session-cookie persistence is browser-dependent, and API clients using bearer tokens must protect them from disclosure. Logout clears the browser cookie but does not revoke a copied JWT before its eight-hour expiry.
