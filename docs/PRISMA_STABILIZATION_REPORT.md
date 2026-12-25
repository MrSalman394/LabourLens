# Prisma Schema and Migration Stabilization

**Date:** 2026-12-22  
**Database safety:** No migration was applied, no database was reset, and no existing database rows were changed. The read-only API migration status check reports the configured database is up to date.

## Decision

`apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/` are the sole canonical operational Prisma schema and migration history. The API package is the runtime owner of Prisma and generates the `@prisma/client` imported by API source. Root Prisma schema/history copies were reviewed and moved intact to `prisma/legacy-schema.prisma` and `prisma/legacy-migrations/`. They are retained for historical comparison and are not migration input. Root package Prisma metadata points client generation at the canonical API schema.

This selection follows observed usage: API source imports PrismaClient, Prisma types and enums from `@prisma/client`; API npm scripts run Prisma from `apps/api`; and the configured database reports all 18 API migrations applied. The API schema is the newer schema.

## Schema comparison

Both schemas use PostgreSQL and `DATABASE_URL`, define 35 enums, and share 41 models. The API schema defines one additional model, `SavedJob`. Schema SHA-256 hashes differed before stabilization.

### Enums

The API schema adds enum values absent from root:

- `JobStatus`: `PAUSED`, `CLOSED`.
- `ApplicationStatus`: `ACCEPTED`.
- `HireStatus`: `PENDING_WORKER_CONFIRMATION`.
- `NotificationType`: `APPLICATION_STATUS_CHANGED`, `INTERVIEW_REQUESTED`, `APPLICATION_REJECTED`, `HIRE_PROPOSED`, `HIRE_DECLINED`, `JOB_UPDATED`, `COMPLAINT_UPDATED`, `VERIFICATION_STATUS_UPDATED`, `ACCOUNT_SECURITY_ALERT`, `ACCOUNT_UPDATED`.

No enum type exists in only one schema; these are member differences.

### Fields, relations, indexes and defaults

- `User`: API adds nullable `termsAcceptedAt` (`terms_accepted_at`) and a `savedJobs` relation.
- `WorkerProfile`: API adds `expectedWageProjectMinor` and nullable JSON `preferences`.
- `Address`: API adds `locationConsent` (default false).
- `JobPosting`: API adds required experience months (default 0), optional start date, duration description, work schedule, qualifications, benefits, requirements text, live-in and gender preferences; changes `status` default from `PUBLISHED` to `DRAFT`; and adds the `savedBy` relation.
- `SavedJob` (API only): composite primary key `(userId, jobPostingId)`, cascading user/job relations, and descending `(userId, createdAt)` index.
- `JobApplication`: API adds a `conversations` relation.
- `Conversation`: API adds optional `jobApplicationId`, `lastMessageAt`, matching relations, and indexes on application ID and descending last-message time.
- `Complaint`: API adds optional conversation/message IDs and a conversation index.

These API schema additions are represented in later API migrations. This report does not propose adding/removing live database objects outside that applied history.

## Migration comparison and operational state

- Root initially had four migration directories; API has 18.
- The four common root/API migration SQL files were SHA-256 compared and are byte-for-byte identical.
- API history has 14 additional migrations, including profile/identity changes, terms acceptance, job marketplace, applications/hiring, location consent, notifications and messaging.
- Two API migration folders share timestamp prefix `20261119120000`: `20261119120000_add_normalized_user_cnic` and `20261119120000_add_user_profile_and_settings_fields`. Both remain unchanged. Renaming an applied migration can cause Prisma checksum/history mismatch, so this is recorded as an unresolved naming issue rather than “fixed” by rewriting history.
- `npm.cmd run db:status` from `apps/api` succeeded on 2026-12-22: 18 migrations found; database schema is up to date. It loaded environment configuration internally but printed no credential values.

## Generated Prisma client ownership

- API implementation, services, DTOs, guards, seeds and tests import `PrismaClient`, `Prisma`, model enums and generated types from `@prisma/client`.
- `apps/api/package.json` owns the Prisma 6 CLI/client dependencies and scripts. `prisma:generate` and `prisma:validate` use `apps/api/prisma/schema.prisma`.
- The root package also depends on `@prisma/client`; its Prisma package metadata now points generation at `apps/api/prisma/schema.prisma` to avoid generating from a second schema.
- Web source does not import Prisma. No other application package was found using a generated Prisma client.

## Migration workflow

1. Edit only `apps/api/prisma/schema.prisma`.
2. Run `npm.cmd run prisma:validate` and `npm.cmd run prisma:generate` from `apps/api`.
3. In a dedicated development database, create a new migration with `npx.cmd prisma migrate dev --name <descriptive_name>`; inspect the generated SQL for data preservation and unintended destructive operations.
4. Check the target database with `npm.cmd run db:status` before deployment.
5. Apply reviewed migrations with `npm.cmd run db:deploy` (`prisma migrate deploy`) in the intended environment. Never use reset against a database containing data.
6. Do not edit or rename applied migration folders. Resolve migration naming/checksum history only through a planned Prisma-supported operational process.

The root migration copies are archived reference material and must not be applied. Existing API migration history remains the authoritative deployed sequence.

## Verification results

| Command | Result |
|---|---|
| `npm.cmd run prisma:validate` (from `apps/api`) | Passed; API schema valid. |
| `npm.cmd run prisma:generate` (from `apps/api`) | Passed; Prisma Client v6.19.0 generated to `apps/api/node_modules/@prisma/client`. |
| `npm.cmd run db:status` (from `apps/api`) | Passed; 18 migrations found and database up to date. |
| `npm.cmd run build` (from `apps/api`) | Passed (`tsc`, exit 0). |
| Existing DB integration tests | Not run: test programs create and delete users, complaints, messages and other records against `DATABASE_URL`. The configured database is `labourlens_db`; it was not established as a dedicated disposable test database. Running these tests would risk changing unrelated user data. Re-run only with an isolated test database. |

## Remaining issue

The duplicate `20261119120000` migration prefix remains. The database currently accepts and reports all 18 migrations as applied. Because migration identity includes folder name and migration content is already deployed, changing either folder name or SQL directly is unsafe. Keep the sequence unchanged until a reviewed reconciliation plan exists.
