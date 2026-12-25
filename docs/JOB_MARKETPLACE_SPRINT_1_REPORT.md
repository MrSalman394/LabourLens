# Job Marketplace Sprint 1 — Backend Reliability Report

**Date:** 2026-12-23  
**Scope:** Employer draft access, apply/close serialization, atomic application reviews, hiring capacity, authorization/privacy review and integration test updates. No Prisma schema or migration changes were needed.

## Files inspected

- `apps/api/src/jobs/jobs.controller.ts`
- `apps/api/src/jobs/jobs.service.ts`
- `apps/api/src/jobs/dto/job.dto.ts`
- `apps/api/src/jobs/dto/application.dto.ts`
- `apps/api/src/jobs/jobs.module.ts`
- `apps/api/src/auth/guards/jwt-auth.guard.ts`
- `apps/api/src/auth/guards/roles.guard.ts`
- `apps/api/src/auth/decorators/roles.decorator.ts`
- `apps/api/src/main.ts`, `apps/api/src/app.module.ts`
- `apps/api/prisma/schema.prisma` and existing job/application migrations
- `apps/api/src/test-jobs.ts`
- `apps/web/src/lib/api.ts`
- `apps/web/src/app/employer/jobs/[id]/edit/page.tsx`
- `apps/web/src/app/jobs/page.tsx`, `apps/web/src/app/jobs/[id]/page.tsx`, `apps/web/src/app/worker/applications/page.tsx`
- Relevant Git status/diff, including the existing service and notifications/messaging test edits.

## Files changed in this sprint

- `apps/api/src/jobs/jobs.controller.ts`
- `apps/api/src/jobs/jobs.service.ts`
- `apps/api/src/test-jobs.ts`
- `apps/web/src/lib/api.ts`
- `apps/web/src/app/employer/jobs/[id]/edit/page.tsx`
- `docs/JOB_MARKETPLACE_SPRINT_1_REPORT.md`

All other pre-existing uncommitted files were left untouched.

## Existing logic preserved

- Preserved the existing job/application models, migration history and unique `(jobPostingId, workerProfileId)` database constraint.
- Preserved the already-present uncommitted BigInt serialization changes in `jobs.service.ts`, including conversion of application expected-pay, job pay and worker wage values for JSON responses.
- Preserved existing endpoint shapes and role guards; added only the employer-owned detail route and its matching client method.
- No migration was added. No database reset or data mutation was performed.

## Bugs fixed and safeguards added

### Employer job detail access

Added `GET /jobs/employer/:id`, guarded for employer role and authenticated user. The service uses `ownedJob()` and returns only the caller’s draft, published or paused job; unrelated jobs return 404. The edit page now uses this owner route. The public `GET /jobs/:id` behavior remains published-only.

### Apply and close serialization

Application creation and employer job transitions now lock the same `job_postings` row using parameterized `SELECT ... FOR UPDATE` queries inside Prisma transactions. Application creation rechecks `PUBLISHED` after acquiring the lock and returns 409 when the job is no longer accepting applications. Close/pause/cancel transitions also re-read current status while holding the lock, then validate the transition. The existing unique application constraint remains the final duplicate protection and duplicate key errors continue to map to 409.

If apply gets the lock first, its application transaction commits while the job is still published, after which close can proceed. If close gets the lock first, apply sees the final status and returns conflict. This serializes both outcomes into a valid order.

### Application review atomicity

Application status transition validation now runs against the transaction’s current row. The status update is conditional on the previously read status (`updateMany` compare-and-set); a concurrent winner causes a conflict instead of an overwrite. Status update, event and audit row remain in one transaction. Event `fromStatus`, `toStatus` and actor reflect the state that was atomically changed.

### Hiring capacity

Employer proposal creation now holds the job row lock while re-reading application state and counting pending/active proposals. Worker response uses the same job lock before changing proposal/application/job state. Proposal and response transactions use serializable isolation and retry Prisma `P2034` serialization failures up to three attempts; exhausted retries return 409. A proposal cannot be created for an unavailable job, an ineligible application, a duplicate hire, or a full capacity.

Moving a job out of a status that allows worker hire responses while a proposal is pending now returns 409, preventing the job from entering a state in which the proposal can neither be confirmed nor resolved through the existing response flow.

Application rejection and worker hire response conditionally update the application from `ACCEPTED`. Rejecting an application also cancels any pending proposal in the same transaction. A concurrent worker response then observes a cancelled proposal, while a racing response that wins first causes the employer review compare-and-set to conflict.

### Authorization and privacy

- Employer detail, edits, status transitions and applicant listing remain employer-role protected and scoped through employer ownership.
- Apply and withdrawal remain worker-role protected and scoped to the worker’s own profile/application.
- Public listing/detail continue to select only published jobs and public address fields; worker profiles are not included.
- Employer applicant responses continue to include useful profile/experience summaries, but qualification projections now omit `credentialUrl`, `verificationRecordId` and `evidenceSource`.
- API responses use 404 for unrelated job/application access and 403 for role violations, consistent with existing service conventions.

## Tests and actual results

Added integration assertions in `apps/api/src/test-jobs.ts` for:

- Own draft retrieval, unrelated employer 404 and worker role rejection.
- Public draft 404 and public published detail privacy.
- Anonymous apply rejection, successful applications and duplicate 409.
- Worker application ownership and employer job ownership for applicant listing.
- Invalid review transition rejection and concurrent review event-chain consistency.
- Concurrent proposals against a single available position; expect one create and one conflict.
- Employer rejection of an application with a pending proposal; verify application rejection, hire cancellation and rejection of a stale worker response.
- Concurrent close/apply serialization, plus a post-close application conflict.

The test script now refuses to execute unless `DATABASE_URL` targets a database whose name contains a `test` segment (for example `labourlens_test`). This protects the configured non-test `labourlens_db` from the suite’s fixture creation and cleanup.

| Command | Result |
|---|---|
| `npm.cmd run build` (from `apps/api`) | Passed; TypeScript compilation includes the updated integration test. |
| `npm.cmd run type-check` (from `apps/web`) | Passed. |
| `npm.cmd run test:jobs` (from `apps/api`) | Intentionally blocked before Nest startup/database access: configured database name did not satisfy the isolated-test database guard. No test data was written. |

No endpoint integration assertions can be reported as passed until the suite runs against a dedicated test database.

## Remaining limitations

- The added row-lock, compare-and-set and hiring capacity tests were not executed against PostgreSQL in this environment. SQL locking behavior and retry outcomes therefore still need integration verification.
- The hiring schema has one hire per application and no dedicated unique capacity constraint across a job’s hires. Capacity safety depends on all proposal/confirmation paths retaining the common job-row lock. Future job/hire mutation paths must use the same lock convention.
- Serializable retries cover Prisma `P2034`; other transient database failures are propagated rather than retried.
- Notifications are written after core transactions. A notification delivery/persistence failure can leave a committed application or hire without its notification; an outbox would be a separate reliability improvement.
- This sprint does not add the missing employer applicant UI or worker application-history page.
- Test isolation is name-guarded, but maintainers should still provision a dedicated test database and ensure its schema/migrations are current before running `test:jobs`.

## Recommended Sprint 2 tasks

1. Add employer applicant listing/review UI using existing `GET /jobs/:jobId/applications` and `PATCH /jobs/applications/:id/review` endpoints.
2. Add `/worker/applications/[id]` to display event history, or remove the current dead “Details & history” link.
3. Provision a dedicated PostgreSQL test database and run `npm.cmd run test:jobs`; fix any integration failures before expanding the workflow.
4. Add stable event ordering (timestamp plus deterministic tie-breaker) and pagination/filtering for employer applicants.
5. Consider a transactional outbox for application, review and hire notifications after core workflows are verified.
6. Add stronger concurrency tests for simultaneous close/apply, review races and last-slot proposal/confirmation interactions.
