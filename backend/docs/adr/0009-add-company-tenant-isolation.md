# 0009. Add Company Tenant Isolation

- **Date:** 2026-12-12
- **Status:** Accepted
- **Scope:** Backend

## Context

TimeOff previously used a single global settings row and had no company identifier on users or leave requests. Supporting multiple companies requires a trusted tenant context and company-scoped reads and writes.

## Decision

Add a Company entity and associate users, leave requests, and company settings with it. Derive the company ID from the authenticated user and scope tenant-owned service queries to that ID. Keep email globally unique so the existing email-only login flow remains unambiguous. Seed and migrate existing data into a default company.

## Alternatives Considered

- **Accept a company ID from API callers:** Rejected because callers could select another tenant.
- **Require a company slug during login:** Rejected for this foundation because it would change the existing login contract and frontend flow.

## Consequences

- **Positive:** Company context is available in authenticated requests and domain events, and tenant data access is scoped server-side.
- **Negative / Trade-offs:** Email addresses remain unique across all companies; creating a company's initial administrator still requires provisioning outside the application.
