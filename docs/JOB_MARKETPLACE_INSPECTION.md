# LabourLens Job Marketplace — Repository Inspection

**Date:** 2026-12-23  
**Scope:** Source/schema inspection only. No application code, database records, or migration files were changed. No runtime/API integration tests were run during this inspection. Claims below distinguish code present from behavior verified by tests.

## Summary

The repository already has a broad NestJS job/application API and a Prisma model set for jobs, requirements, applications, events, hires, employer/worker profiles, categories and skills. Employer job creation/list/edit/status controls, public job search/detail, worker applications, and a worker application list are represented in the web app. The main marketplace gap is the employer applicant-management experience: backend applicant/review endpoints exist, but there is no employer applicant page or component calling them. The worker application “Details & history” link points to a route that is absent.

The source contains several meaningful safeguards: worker-only application routes, employer ownership checks, published-only application creation, a unique job/worker application constraint, application transition validation, event creation and audit writes. Concurrency handling is incomplete for close-vs-apply, review status changes, and hiring proposal slot allocation. Runtime correctness remains **needs verification** because no live endpoint/integration suites were run here.

## Status by required functionality

| Functionality | Status | Source evidence / limitation |
|---|---|---|
| Employer job creation | **Partially implemented** | `POST /jobs` creates a draft; employer form sends data and supports “Save draft”. Runtime and validation edge cases need tests. |
| Job editing | **Partially implemented** | `PUT /jobs/:id` and an edit page exist; service restricts edits to owned draft/published/paused jobs. Draft detail loading appears blocked by the public detail guard (see risks). |
| Job publishing | **Partially implemented** | `PATCH /jobs/:id/status` with `DRAFT → PUBLISHED` exists; create form also creates then separately publishes. Not atomic as a two-request UI action. |
| Job closing | **Partially implemented** | Status transitions include closing published/paused/in-selection/filled jobs. No close confirmation or lifecycle runtime evidence. |
| Public job discovery | **Partially implemented** | `GET /jobs` returns published jobs; `/jobs` page calls it and renders results. |
| Search/filter/pagination | **Partially implemented** | API supports query, category, city/locality, pay, experience, schedule, engagement, sort and page/limit; UI exposes query/city/category/engagement/schedule/sort/page. Filters are not all surfaced; DTO behavior needs runtime checks. |
| Job details | **Partially implemented** | `GET /jobs/:id` and `/jobs/[id]` UI exist for public jobs. Employer draft/paused detail access is likely broken because this handler is marked public and its guard skips authentication. |
| Worker applications | **Partially implemented** | Worker-only `POST /jobs/:id/applications`, apply form on job detail, and worker list page exist. No successful runtime workflow verified. |
| Duplicate application prevention | **Implemented in source; needs verification** | Prisma unique `(jobPostingId, workerProfileId)` plus `P2002` → 409 handling. Correct concurrent duplicate prevention follows from the DB constraint if it is applied. |
| Application withdrawal | **Partially implemented** | Worker-only `DELETE /jobs/applications/:id`; service restricts withdrawable states and writes status/event. UI exposes withdrawal for selected states. |
| Employer applicant management | **Partially implemented** | `GET /jobs/:jobId/applications` and `PATCH /jobs/applications/:id/review` exist, but no employer page/route uses them. |
| Shortlisting and rejection | **Partially implemented** | Review DTO/service allow shortlist, interview, accept and reject with transition checks; no employer UI. |
| Hiring confirmation | **Partially implemented** | Employer proposal, worker response and hire listing endpoints exist. Hiring is beyond the first workflow slice; concurrency and UI coverage need follow-up. |
| Application event history | **Partially implemented** | `ApplicationEvent` is written for submit, transition, withdrawal and hire changes; detail API includes ordered events. Worker detail route linked by UI is missing, so history is not currently reachable through that link. |
| Ownership and role authorization | **Implemented in source; needs verification** | Class-level JWT/role guards; worker/employer role decorators; service-level ownership checks for jobs and employer applications; worker ownership checks for own applications. Admin role bypass is provided by `RolesGuard`. |

“Implemented in source” means source-level safeguards/logic exist. It does not claim that a deployed database, browser flow or API integration has been exercised.

## Existing database models and relations

Canonical schema inspected: `apps/api/prisma/schema.prisma`.

- `EmployerProfile` belongs to `User` and owns many `JobPosting` records.
- `WorkerProfile` belongs to `User`; it links to a primary `Category`, many `WorkerSkill`, `WorkerExperience`, `WorkerQualification` and `WorkerAvailability` records, and many `JobApplication` records.
- `Category` has a self-referential parent/children hierarchy, skills, worker profiles and jobs. `Skill` belongs to a category and relates to worker skills and job requirements.
- `JobPosting` belongs to employer profile, category and address; it has requirements, applications, hires through applications, match runs, extraction runs, conversations and saved-job relations.
- `JobRequirement` belongs to a job and optionally a skill.
- `JobApplication` belongs to a job and worker profile; it has status, application events, optional hire and conversations.
- `ApplicationEvent` belongs to an application and records actor, previous/next status, note and timestamp.
- `Hire` is linked one-to-one to an application and stores employer/worker user IDs, agreed terms and lifecycle status.
- `SavedJob` has composite primary key `(userId, jobPostingId)` and cascading relations.
- Relevant enums include `JobStatus` (`DRAFT`, `PUBLISHED`, `PAUSED`, `IN_SELECTION`, `FILLED`, `CLOSED`, `COMPLETED`, `CANCELLED`), `ApplicationStatus` (`APPLIED`, `VIEWED`, `SHORTLISTED`, `INTERVIEW_SCHEDULED`, `ACCEPTED`, `HIRED`, `REJECTED`, `WITHDRAWN`) and `HireStatus`.
- Relevant constraints/indexes: unique `(jobPostingId, workerProfileId)` for applications; application indexes by worker/status and job/status/date; job status/category/date and employer indexes; unique job requirement ownership is not specified beyond row ID; `Hire.jobApplicationId` is unique.

No additional job/application models appear necessary for the first workflow. Before proposing schema work, confirm live DB constraints match this canonical schema and migration history. Existing application event and audit models already support history; do not duplicate them.

Relevant API migration files present are `20261201163227_phase3_job_marketplace`, `20261201164207_phase3_required_experience`, and `20261201170000_phase4_application_hiring`. The later `20261202100000_expand_profiles_and_location_consent` and `20261203000000_phase6_notifications_messaging` migrations also touch related profile/location or notification/message entities. No migration SQL was changed or applied during this inspection.

## Existing backend module and endpoints

There is one `JobsModule` (`apps/api/src/jobs`); no separate ApplicationsModule exists. It imports Prisma and registers `JobsController`/`JobsService`. DTOs use `class-validator`, and the app has a global validation pipe with whitelist and rejection of non-whitelisted fields.

| Method | Route | Access | Purpose |
|---|---|---|---|
| `POST` | `/jobs` | Employer | Create draft job. |
| `GET` | `/jobs/employer/mine` | Employer | List own jobs. |
| `GET` | `/jobs/employer/:id/stats` | Employer | Own job counts. |
| `PUT` | `/jobs/:id` | Employer | Edit owned job. |
| `PATCH` | `/jobs/:id/status` | Employer | Transition owned job status. |
| `DELETE` | `/jobs/:id` | Employer | Soft-delete owned draft only. |
| `GET` | `/jobs` | Public | Published job search/filter/pagination. |
| `GET` | `/jobs/:id` | Public decorator | Public job detail; employer draft visibility issue below. |
| `POST` | `/jobs/:id/applications` | Worker | Apply to published job. |
| `GET` | `/jobs/applications/me` | Worker | Current worker’s applications. |
| `GET` | `/jobs/applications/:id` | Worker or employer | Application detail, guarded by service ownership. |
| `DELETE` | `/jobs/applications/:id` | Worker | Withdraw own application in allowed states. |
| `GET` | `/jobs/:jobId/applications` | Employer | Applicants for owned job. |
| `PATCH` | `/jobs/applications/:id/review` | Employer | View/shortlist/interview/accept/reject transition. |
| `POST` | `/jobs/applications/:id/hire` | Employer | Propose hiring terms. |
| `PATCH` | `/jobs/hires/:id/respond` | Worker | Accept/reject a proposal. |
| `GET` | `/jobs/hires/me` | Worker or employer | Current user hires. |
| `GET`, `POST`, `DELETE` | `/jobs/saved/me`, `/jobs/:id/save` | Worker | Saved jobs. |

Authorization is applied through class-level `JwtAuthGuard`/`RolesGuard`, route `@Roles`, and service ownership checks. `@Public()` on list and detail bypasses JWT authentication; therefore optional `@CurrentUser` is not established on these endpoints by the current guard implementation.

## Existing frontend pages and integration

- Employer: `/employer/dashboard`, `/employer/jobs`, `/employer/jobs/new`, `/employer/jobs/[id]/edit`.
- Worker: `/worker/dashboard`, `/worker/applications`, `/worker/saved-jobs`.
- Public marketplace: `/jobs`, `/jobs/[id]`.
- `ApiClient` has methods for job listing/detail/create/update/status, employer jobs, apply, worker applications, withdrawal, employer job applications, review, hiring, and saved jobs.
- Job forms load categories and skills through the shared client and load the employer’s saved address through the profile API. New job UI can create a draft or create then publish it.
- Employer dashboard currently shows employer profile UI; job management is linked separately. Job list supports edit/status controls but does not link to applicant review.
- Worker application list shows status and withdrawal/hiring response. “Details & history” links to `/worker/applications/${id}`, but repository route enumeration found no matching page. There is no employer applicant list/review page.
- Landing-page job examples are marked sample/demo; the `/jobs` listing page itself calls the API rather than relying on those landing examples.

## Security and data-integrity findings

### P1 — Fix before calling the first workflow complete

1. **Employer draft detail/edit read path likely fails.** `GET /jobs/:id` is `@Public()`. `JwtAuthGuard` exits before Passport attaches a user, and service `findOne` only allows non-published jobs when role is employer/admin. The edit screen calls `ApiClient.getJob`, so an employer cannot reliably fetch its own draft through this route. Add an authenticated owner-only employer detail endpoint or change the guard/route contract so optional auth is actually validated; keep public detail restricted to published jobs.
2. **Application history link is broken.** `/worker/applications` links to `/worker/applications/${id}` but no route exists. The API detail endpoint returns events; implement the page or remove the dead link in the approved implementation phase.
3. **No employer review UI.** Backend endpoints are present, but employers have no screen to list applicants, inspect application details, shortlist/reject, or see event history. This blocks the requested end-to-end marketplace workflow.
4. **Close-vs-apply race.** `apply()` reads `PUBLISHED` before beginning the application transaction. Job transition writes status separately. A concurrent close can occur after the read and before application insert, allowing an application on a now-closed job. Recheck/lock job status within the application transaction and coordinate closing with the same concurrency strategy.
5. **Hiring slot race.** `proposeHiring()` counts pending/active hires outside its transaction and then inserts. Two employer requests can both observe an available slot and overbook. `workerRespondToHire()` uses serializable isolation, but proposal creation does not. Add serialized/conditional capacity enforcement and retry handling; consider a DB-enforced allocation design if needed.
6. **Review transition race.** `reviewApplication()` reads current status before `changeApplicationStatus()` starts a transaction; the transaction reloads current status but does not compare-and-set against the validated state. Concurrent reviews may overwrite one another and create misleading event transitions. Validate and update atomically from a locked/current row.
7. **Application payload privacy needs minimization review.** `applicationInclude` returns worker profile details plus full experience and qualification rows, including employer names, credential URLs and evidence-source fields. This endpoint is employer-authorized and tied to owned jobs, which is the correct boundary, but review whether credential URLs should be exposed before verification/access policy is established. Public job detail uses a separately restricted employer/address selection and does not include worker data.

### Existing source protections

- `apply()` requires a non-deleted worker profile and queries the job with `status: PUBLISHED` and `deletedAt: null`.
- Duplicate applications hit a database unique constraint and map Prisma `P2002` to conflict.
- Job edits/status changes/applicant lists use `ownedJob()` against the authenticated employer profile.
- Worker application list/detail/withdraw verify the application belongs to the authenticated worker; unrelated records return not found.
- Employer application review resolves the job through `ownedJob()`.
- Job and application transition allowlists reject invalid transitions; withdrawal only allows selected pre-hire states.
- Application events and audit rows are written transactionally with submissions/status changes in the inspected paths.
- No runtime test evidence was gathered for these protections in this inspection.

## Missing/incomplete work

- Employer applicant-management route and UI; applicant filters/status counts and actions.
- Worker application detail/history page.
- An authenticated owner detail path for draft/paused employer jobs.
- Atomic close/publish vs apply handling and robust transaction/concurrency handling for review/hiring.
- Pagination for employer applicant listing; current service retrieves the full list.
- More complete frontend filter controls (locality, pay range, experience) despite backend query support.
- Typed web API models replacing `any` on marketplace APIs/forms.
- UI indication of already-applied state; `applied` is local-only and resets on refresh. API prevents duplicates, but UI can still offer a repeat submit.
- End-to-end verification of form field mapping, money units, role checks, status transitions, errors and notifications.

## Database changes required

**No new models are currently indicated for the first workflow.** Existing models/constraints cover job posting, requirements, application uniqueness, event history and employer/worker relations. First verify the deployed DB’s migration status and whether the unique application constraint is applied. Potential concurrency enforcement changes must be designed as additive, reviewed migrations only after selecting a safe strategy. No schema changes should be made solely to add applicant pages or endpoints.

## Recommended API shape

Existing paths mostly cover the needed workflow. Prefer small, additive contract corrections over replacing the module:

1. `POST /jobs` — employer creates draft.
2. `GET /jobs/employer/mine` — employer list, with status/count summaries.
3. `GET /jobs/employer/:id` — authenticated owner detail for draft/edit (new route; do not expose draft data through public detail).
4. `PUT /jobs/:id` — update owned editable job.
5. `PATCH /jobs/:id/status` — publish/close with allowed transition validation and concurrency-safe update.
6. `GET /jobs` and `GET /jobs/:id` — public published listings/details, with validated filters and pagination.
7. `POST /jobs/:id/applications` — worker apply only if still published; unique conflict response for duplicates.
8. `GET /jobs/applications/me` and `GET /jobs/applications/:id` — worker-owned details/history.
9. `GET /jobs/:jobId/applications?page=&limit=&status=` — owned-employer applicant list (extend existing endpoint with pagination/filtering).
10. `PATCH /jobs/applications/:id/review` — owned employer status transition; atomically write event/audit record.

Use consistent 400/401/403/404/409 responses, stable typed response DTOs, and explicit privacy-safe worker application projections. Existing hire routes can remain a later slice after core apply/review is proven.

## Recommended frontend implementation sequence

1. Repair authenticated employer job detail loading for owned drafts and add route-level error/loading/ownership handling.
2. Complete employer draft → edit → publish flow; verify field mapping against DTOs and show API validation errors by field.
3. Confirm public listing filters, pagination, and detail rendering only expose published jobs.
4. Complete worker apply flow: signed-in role gating, applied-state hydration, duplicate conflict handling, and successful application list refresh.
5. Add employer applicant list from each job, applicant status/filter views, worker summary with privacy-safe fields, and review actions (view/shortlist/reject/interview where approved).
6. Add the worker application detail/history page and use API event history.
7. Add accessible loading, empty, failure, stale-state and action-confirmation states; remove dead links.
8. Add end-to-end tests for the full employer-create/publish → worker-discover/apply → employer-review path.

## Test plan

Run only against an isolated test database with a known fixture/reset policy:

- **Job lifecycle:** employer creates draft; validates category, skills, address ownership and pay range; edits draft; publishes; closes; invalid transitions fail; another employer cannot read/edit/transition it.
- **Discovery:** public list/detail return published only; query/category/city/pay/schedule/experience/order/page/limit boundaries; draft/paused/closed hidden.
- **Application:** worker applies to published job; non-worker is denied; draft/closed job rejected; repeat and concurrent duplicate both return conflict; closing concurrently with apply cannot create a post-close application.
- **Ownership/privacy:** worker sees/withdraws only own application; employer sees applicants only for owned job; unrelated account cannot access detail/review; public responses omit applicant/profile identity data and private address coordinates.
- **Review/history:** valid and invalid status transitions; concurrent review behavior; each accepted transition creates exactly one event with correct from/to status and actor; event ordering and note visibility.
- **UI E2E:** employer create/save draft/edit/publish; worker search/filter/detail/apply; employer applicant list/review; worker sees status/history. Cover no jobs, no applicants, duplicate submit and API unavailable states.
- **Concurrency:** simultaneous close/apply, simultaneous employer proposals for a final slot, and simultaneous reviews. Assert no invalid state, over-allocation, or inconsistent event chain.

## Working tree preservation

At inspection, `apps/api/src/jobs/jobs.service.ts` and `apps/api/src/test-notifications-messaging.ts` already had uncommitted edits. The jobs service edit adds BigInt serialization for pay values on application/job/worker response objects; this report inspected that working-tree version and did not alter it. Other pre-existing API/web/config/documentation changes were also left untouched.
