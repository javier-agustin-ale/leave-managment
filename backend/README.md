# Leave Management Backend

NestJS API using strict TypeScript, Prisma, and PostgreSQL.

## Local setup

Requirements: Node.js 22.18 or newer, npm, and Docker Compose.

From the repository root, start PostgreSQL:

```bash
docker compose up -d
```

Then from `/backend`:

```bash
npm install
npx prisma migrate dev --name init
npm run db:seed
npm run start:dev
```

The API listens on port `3000`; OpenAPI documentation is available at
[`http://localhost:3000/api/docs`](http://localhost:3000/api/docs).

## Slack webhook encryption

Set `SLACK_WEBHOOK_ENCRYPTION_KEY` to a securely stored 32-byte hexadecimal
key before configuring Slack integrations. Generate a local key with
`openssl rand -hex 32`; do not commit the generated value. Keep the key backed
up securely, as saved webhook URLs cannot be decrypted without it.

## Administrator user management

The `/users` endpoints require a Bearer access token and the
`ADMINISTRATOR` role. User responses never include password hashes.

| Method   | Endpoint              | Description                                                                                                                                                                   |
| -------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/users`              | Create a user. Requires `email`, `password`, `fullName`, and `role`; `annualVacationAllowance` defaults to `20`, and an optional `teamLeaderId` must refer to an active user. |
| `GET`    | `/users`              | List users, including basic team leader information.                                                                                                                          |
| `PATCH`  | `/users/:id`          | Update `fullName`, `role`, `annualVacationAllowance`, `teamLeaderId`, or `isActive`. Set `teamLeaderId` to `null` to remove the assignment.                                   |
| `DELETE` | `/users/:id`          | Deactivate a user without deleting their account or leave history.                                                                                                            |
| `GET`    | `/users/availability` | Return active users and approved leave overlapping the requested date range, with a computed presence status.                                                                 |

Availability accepts optional `startDate` and `endDate` date strings, `status`
(`PRESENT` or `ABSENT`), and `teamLeaderId`. Omitted dates default to today;
date-only ranges include both days. A user is `ABSENT` when an approved leave
overlaps the range, otherwise `PRESENT`. The status and team-leader filters
apply to the returned active users.

## Company analytics

`GET /analytics/company` requires an authenticated `ADMINISTRATOR` and accepts
an optional `year` query parameter. The year defaults to the current UTC year;
future years and non-integer values are rejected. The company is always taken
from the authenticated user. Analytics include approved employee-days for all
employees, including deactivated accounts, and return twelve monthly buckets
for every leave type.

For the current year, selected-year totals end on the current UTC date. The
year-comparison chart uses the equivalent period in the previous year, while
the previous-year KPI is a full-calendar-year total. Analytics aggregates
persisted daily employee-day allocations, so report requests do not call the
holiday provider. New leave requests still use the current company holiday
settings, weekend rules, and half-day flags to calculate and persist those
allocations.

After applying the daily-usage migration, backfill existing leave requests:

```bash
npx prisma migrate deploy
npm run db:generate
npm run db:backfill-analytics-daily-usage
```

The backfill is idempotent, includes pending requests for future approvals, and
uses the company's current holiday settings. Historical holiday settings were
not snapshotted, so backfilled values may differ from the original
request-level `workingDays`. The backfill requires holiday data for the
requests' years; it reports failures rather than storing guessed allocations.
For years before the v4 holiday endpoint's supported range, the holiday service
normalizes the historical v3 response into the same internal format.

## Seed accounts

The seed is safe to rerun and creates:

| Role          | Email                   | Password       |
| ------------- | ----------------------- | -------------- |
| Administrator | `admin@company.com`     | `Admin123!`    |
| Team Leader   | `leader@company.com`    | `Leader123!`   |
| Employee      | `employee1@company.com` | `Employee123!` |
| Employee      | `employee2@company.com` | `Employee123!` |

These are development credentials; replace them before using a non-local
environment.
