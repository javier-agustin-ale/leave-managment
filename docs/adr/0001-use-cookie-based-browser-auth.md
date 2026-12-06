# 0001. Use Cookie-Based Browser Authentication

- **Date:** 2026-12-06
- **Status:** Accepted
- **Scope:** Full-Stack

## Context

The browser client previously stored JWTs in `localStorage`, exposing access tokens to JavaScript and requiring client-side persistence. The application needs a fresh authenticated profile after reload while keeping browser auth state out of persistent JavaScript storage.

## Decision

Store the JWT in an `HttpOnly`, `SameSite=Lax` session cookie, with `Secure` enabled in production. Limit JWT validity to eight hours. Return only the user profile from login, hydrate the Angular in-memory auth signals from `/auth/me` before route guards run, and clear the cookie through `/auth/logout`. Send credentials only to the API. Require the exact configured frontend `Origin` for state-changing requests and use that same origin for credentialed CORS.

## Alternatives Considered

- **Keep JWTs in `localStorage`:** Rejected because JavaScript can read tokens, increasing the impact of script injection.
- **Use server-side sessions:** Rejected to preserve the existing JWT model and avoid adding server-side session persistence.
- **Rely on `SameSite=Lax` alone:** Rejected because explicit Origin validation provides an additional CSRF defense for state-changing browser requests.

## Consequences

- **Positive:** Access tokens are unavailable to application JavaScript; profile hydration uses fresh backend data; state-changing browser requests are restricted to the configured frontend origin.
- **Negative / Trade-offs:** Browser requests must include credentials, and deployment must configure matching frontend CORS and Origin values. Session-cookie persistence depends on browser behavior. Logout clears the cookie but does not revoke a copied JWT before its eight-hour expiry.
