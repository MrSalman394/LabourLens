# LabourLens Codebase Audit

**Audit date:** 2026-12-01  
**Scope:** Repository source, configuration, migrations, API/web routes, installed tooling, and checks run from this workspace. Environment file values were not inspected or copied into this report.

## Executive summary

LabourLens is an in-progress monorepo. The Next.js web app builds and type-checks, and the NestJS API compiles. API auth and profile integration scripts passed against the configured local PostgreSQL/PostGIS database; Prisma reports all 12 API migrations applied. The currently working scope is account authentication, profile management, taxonomy reads, spatial address storage, and administrator overview/user-list endpoints.

The project is not yet a functioning worker/employer marketplace. Public marketplace cards and most worker/employer dashboards are illustrative or account shells. Jobs, applications, hiring, matching, messaging, notifications, complaints, payments, attendance, mobile, and vision AI are represented in data models or plans, without complete API/UI workflows. Several integration and security gaps need attention before deployment.

## Architecture and technology

| Layer | Current implementation |
|---|---|
| Web | Next.js 14 App Router, React 18, TypeScript, Tailwind CSS, Lucide icons. Next route handlers proxy authentication and admin requests. |
| API | NestJS 12, TypeScript, REST controllers, Passport JWT strategy, cookie parsing, Helmet, global DTO validation and throttling. No WebSocket gateway is registered. |
| Database/ORM | PostgreSQL with PostGIS; Prisma 6.19 schema/client and 12 API migrations. |
| Authentication | CNIC + password; Argon2id hashes; short-lived JWT access token; opaque, hashed, rotating refresh tokens persisted in auth sessions; HttpOnly cookies for web. |
| Mobile | No Flutter/Dart source found; only a README. |
| AI | No Python source or service config found; only a README. |
| Infrastructure | Only a README in `infrastructure`; no Docker Compose, Dockerfile, Nginx, Redis or object-storage configuration found. |
| Root workspace | Root package manifest only declares Prisma client; no workspace scripts/orchestration. API and web have separate package manifests and lockfiles. |

## Features by implementation status

### Working and verified in source/checks

- Worker and employer registration, CNIC login, logout, refresh-token rotation and reuse detection, password reset and email verification endpoints.
- Role checks for admin/employer/worker routes and protected profile operations.
- Sanitized current-user data; Argon2id password changes; session revocation; account status checks.
- Worker profile, skills, experience, qualifications, availability, portfolio and address operations; public worker profile.
- Employer profile, preferences and address operations; public employer profile.
- General profile, avatar upload/removal, privacy and notification preferences, session management, password/email/phone change, deactivation and deletion request endpoints.
- Taxonomy category/skill read endpoints.
- PostGIS-backed address coordinate writes through parameterized SQL.
- Admin overview metrics and paginated/searchable user listing endpoints.
- API input DTO validation, a global 30-request/minute throttler, Helmet, and configured CORS allow-list.
- Auth, profile, profile-system, API compile, Prisma validation, migration-status, web type-check and web production build checks passed in this environment (details below).

### Partial, shell-only, or demo

- Landing page has interactive search/FAQ and many skill/city/category sections, but profile/job/match/request examples are hard-coded demonstration data. They are clearly labeled and do not come from marketplace endpoints.
- Registration and login screens call Next route handlers which proxy the API. This connection is sensitive to URL and cookie configuration described in Risks.
- Worker, employer and moderator dashboards load current-user/profile information, but do not implement job, application, hiring or moderation workflows. Admin dashboard and user list do call API endpoints.
- Profile management API is broad, but most functionality is exposed only in the profile screen; email/phone change and deletion request behavior is not verified by the included integration scripts.
- Dashboard route `/dashboard/[role]` is a compatibility/role landing route, not a separate marketplace workflow.
- Email verification/password reset links are not sent through an SMTP provider in development. The service logs raw tokens when no provider is configured; never use that behavior with real accounts or shared logs.
- Avatar files are stored on local disk under the API process working directory and served statically; no durable object-storage service or deployment volume is configured.
- Seed scripts exist for admin, taxonomy and local marketplace test accounts. They are development provisioning helpers, not production onboarding/workflows.

### Planned or absent as user workflows

- Job create/edit/publish/search/detail and employer/worker job discovery.
- Applications, employer review/shortlisting, offers/counter-offers, hiring lifecycle, reviews/ratings.
- Matching service, candidate ranking, model execution, XAI factor calculation/presentation, and model evaluation execution.
- Verification document submission/review/moderation tools and complaint case management.
- Conversations, messages, persisted notification delivery, saved jobs/profiles, and user-facing notification inbox.
- Attendance, clock in/out, geofences, biometric confirmation, spoof detection and offline sync.
- CCTV ingestion, PPE detection, tracking, zone breaches, alerts, video grid and compliance exports.
- Functional Flutter app and Python AI service.
- Payment processing (the project documentation also places fiat payment processing out of scope).

## Web/API integration findings

- Admin overview and user-directory pages use working Next server routes that proxy to API routes. The worker/employer/moderator pages primarily fetch identity/profile data, not business activity.
- Registration/login proxy routes and other Next API routes use `NEXT_PUBLIC_API_URL`, with fallback `http://localhost:4000`. The web example file documents `NEXT_PUBLIC_API_BASE_URL`; that documented setting is ignored by these handlers and by `ApiClient`.
- `ApiClient` defaults its direct API calls to `http://localhost:4000`, while some authentication calls correctly use same-origin Next routes. This causes split URL behavior and may bypass the proxy in some profile/taxonomy calls.
- `apps/web/src/lib/api.ts` sends admin search as `search=...`, but the Nest DTO/service use `q`; the UI search term therefore is not applied by the service.
- Login, registration and admin proxy wiring use base API paths (`/auth`, `/admin`) consistent with the current Nest app, which does not set a global prefix. The `.env.example` URL suffix `/api/v1` is not implemented by Nest.
- Browser middleware checks cookies that the login handler sets, but trusts a client-supplied role cookie for page routing. Backend JWT role guards remain the actual authorization control; middleware must not be treated as a security boundary.
- Refresh behavior is implemented in the `/api/auth/me` route, but the API client swallows `getMe()` errors and reads sessionStorage-cached role data; UI may show stale/unavailable identity without a clear API error.

## Database, migrations and seed scripts

- `apps/api/prisma/schema.prisma` has 32 models covering identity, profile, jobs, applications, matching, verification, reviews, messaging, notifications, complaints, audit and payments. Schema entities do not imply endpoints exist.
- API migration status reports **12 migrations found; database schema is up to date**. `prisma validate` passes.
- Root `prisma/schema.prisma` differs from the API schema and root migration history contains only four directories, while API history has 12. The API README correctly identifies its schema as operational; root copies are a drift risk. Establish one canonical schema/history and remove drift only through a reviewed migration plan.
- Migration folder names include two entries with the same timestamp prefix `20261119120000`; Prisma currently recognizes both, but unique, sequential names would improve operational clarity and portability.
- Admin and marketplace-user seed scripts refuse overwrites and hash passwords. The test suite performs database writes and cleanup; run it only against a dedicated development/test database.
- There is no general automated migration-diff check or CI workflow in the repository. Current status verifies the configured local database only.

## Build, test and local run status

| Check | Result |
|---|---|
| Web `npm.cmd run lint` | Not runnable: ESLint is absent from web dependencies; command reports it must be installed. |
| Web `npm.cmd run type-check` | Passed (`tsc --noEmit`). |
| Web `npm.cmd run build` | Passed (Next.js production build, 26 static pages/routes). |
| API `npm.cmd run build` | Passed (`tsc`). |
| API `npm.cmd run test:auth` | Passed: 15 checks, database-backed. |
| API `npm.cmd run test:profile` | Passed: 11 checks, database-backed. |
| API `npm.cmd run test:profile-system` | Passed: 49 assertions, database-backed. |
| API standard lint / type-check / Jest suite | No corresponding scripts/configuration found. TypeScript compilation is the available type/build check. |
| Prisma `validate` | Passed. |
| Prisma `migrate status` | Passed; configured local database up to date with 12 migrations. |
| API `test:db` | Not run separately; it is a database-connectivity diagnostic, while integration suites already connected successfully. |
| Full monorepo/Docker startup | Not available: no Compose/Docker service definitions or root orchestration scripts. |

Local prerequisites evidenced by the checks: Node/npm, installed API/web dependencies, a reachable PostgreSQL database with PostGIS and a valid API environment. Do not copy real credentials into docs. From PowerShell, `npm.cmd` avoids the local `npm.ps1` execution-policy issue.

## Bugs and risks

1. **Frontend environment variable mismatch:** documented `NEXT_PUBLIC_API_BASE_URL` is not read by actual callers, which read `NEXT_PUBLIC_API_URL`. In production, browser-exposed variables should not be used for private server-to-server origins; use a server-only backend URL.
2. **API prefix mismatch:** root/web examples describe `/api/v1`, but Nest has no `setGlobalPrefix`; deployment proxy configuration is absent. Align contracts and URL configuration before deployment.
3. **Auth proxy duplication:** Next login/registration set both `labourlens_*` and raw `accessToken`/`refreshToken` cookies; API also emits raw cookies. Duplicate token cookies increase confusion and expand exposure surface. Standardize one cookie contract.
4. **Role cookie trust:** middleware uses a role cookie for navigation/access redirection. It is not signed by Next and can be forged; retain all authorization at API and avoid relying on it for sensitive data.
5. **Development token logging:** `EmailService` logs raw verification and reset tokens when SMTP is absent. This is acceptable only for isolated local development; redact/remove token output in shared or production logs.
6. **Fallback JWT secret:** token services and JWT strategy use a known hard-coded fallback secret. Startup should fail closed when secrets are missing or weak, especially outside development.
7. **Web API client typing:** `ApiClient` uses `any` broadly, weakening response and request checking despite strict web TypeScript.
8. **Account deletion is a request endpoint:** it records a request; it does not itself erase an account. UI copy and data-retention expectations should be clear.
9. **Profile image storage:** local disk uploads can be lost or exposed differently across deployments; establish limits, retention and durable private/public storage policy before production.
10. **Sensitive operational data:** CNIC and contact details require strict masking, access control, retention limits, and review of logs and exports. Existing sanitized profile responses and hashed IP/session tokens are positive controls, but need broader tests.
11. **Root/API schema drift and absent CI:** schema and migration duplication can lead to applying the wrong history. No automated build/test pipeline is present.
12. **Lint unavailable:** web lint command is defined but cannot run because ESLint is not installed. API has no lint script.
13. **CORS without origin:** API intentionally permits requests without an Origin for mobile/server clients; production callers still need authentication and the allowed-origin list must be configured narrowly.
14. **Global rate limit:** one 30/minute limit is applied across routes; tune and add stricter policies for login, password reset, and account-sensitive endpoints.

## Security review

**Positive controls observed:** Argon2id password hashing, generic invalid-login response, hashed opaque refresh tokens, refresh rotation and reuse detection, refresh-session revocation, access-token expiry/password-change invalidation, HttpOnly cookies, role guards on protected API controllers, DTO whitelist/rejection, Helmet, parameterized coordinate SQL, CNIC masking in selected payloads, avatar MIME/size/magic-byte checks, and basic audit events.

**Priority follow-up:** remove the known fallback secret and require strong runtime secrets; stop raw token logging; standardize cookies and proxy URLs; validate authorization independently of middleware; review cross-site request protections for cookie-authenticated mutations; add targeted auth throttles; and audit profile/session/account deletion paths for sensitive data and token invalidation. This was a source-level review, not a penetration test.

## Existing uncommitted work

At audit start, `git status --short` showed numerous modified and untracked source, schema, migration, documentation and upload files. I did not edit application code. This audit adds/updates documentation only; preserve and review existing working-tree changes before staging or resetting anything.
