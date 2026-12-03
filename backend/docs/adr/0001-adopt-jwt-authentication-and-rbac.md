# 0001. Adopt JWT Authentication and RBAC

- **Date:** 2026-12-03
- **Status:** Accepted
- **Scope:** Backend

## Context

The leave-management API needs authenticated user access and role-based authorization. User credentials and role assignments are stored in PostgreSQL through Prisma. Login must reject invalid credentials and inactive users, while authorization should use current account status and role data.

## Decision

Use bcrypt to verify passwords and NestJS Passport with JWT Bearer tokens for authentication. Load `JWT_SECRET` through `ConfigService` and expire tokens after one day. The JWT strategy reloads the user from Prisma on each request, rejects missing or inactive users, and attaches the current ID, email, role, and team-leader ID to the request.

Provide a public `POST /auth/login` endpoint and protect `GET /auth/me` with `JwtAuthGuard`; the profile endpoint returns selected public fields without the password. Use a `Roles` decorator and `RolesGuard` for role checks, plus `CurrentUser` for typed access to the authenticated request user. Document the routes and response schemas with Swagger, applying bearer authentication only to protected endpoints.

## Alternatives Considered

- **Server-side sessions:** Rejected in favor of stateless Bearer tokens for API clients.
- **Trust role and status claims in the JWT:** Rejected because authorization could remain stale after a role change or account deactivation.

## Consequences

- **Positive:** Reusable guards and decorators provide consistent role checks, and Prisma-backed validation uses current role and active status.
- **Negative / Trade-offs:** Each authenticated request requires a database lookup; tokens remain valid for up to one day unless access is otherwise revoked.
