---
applyTo: "**"
---

## Architectural Decision Records (ADRs)

When we make a significant architectural, design, library, or data-model decision—or when I ask you to document a decision—create an ADR file in the appropriate folder based on its scope:

- **Backend decisions** (APIs, database, auth, server logic): `backend/docs/adr/`
- **Frontend decisions** (UI, state management, routing, client libraries): `frontend/leave-managment/docs/adr/`
- **Cross-cutting / full-stack decisions** (Docker, monorepo setup, shared contracts): `docs/adr/`

### Rules

1. Check the target `adr/` folder first to find the highest existing number and increment it independently per folder (e.g., `0001-use-postgresql.md`, `0002-adopt-jwt-auth.md`). Create the `docs/adr/` directory if it does not exist.
2. Keep the filename lowercase, kebab-case, and prefixed with a 4-digit number.
3. Do not include raw chat logs or trial-and-error steps—only the final decision and reasoning.
4. Keep each ADR concise and strictly use this template:

# [NUMBER]. [Short Title of Decision]

- **Date:** YYYY-MM-DD
- **Status:** Accepted
- **Scope:** Backend | Frontend | Full-Stack

## Context

What problem or requirement prompted this decision? Include key constraints.

## Decision

What did we decide to do? Be specific about tools, patterns, or architecture.

## Alternatives Considered

- **[Option A]:** Why it was rejected.
- **[Option B]:** Why it was rejected.

## Consequences

- **Positive:** Benefits we gain.
- **Negative / Trade-offs:** Costs, complexity, or limitations we accept.
