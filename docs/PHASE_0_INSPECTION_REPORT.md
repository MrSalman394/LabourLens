# LabourLens Phase 0 — Repository Inspection Report

**Inspection date:** 2026-12-22  
**Scope:** Read-only inspection of repository structure, Git state, manifests, API URL use, Prisma schemas/migrations, authentication, logging, tooling, tests, and environment templates. No application code or configuration was changed. The report itself is a new documentation file.  
**Secret handling:** Actual `.env` files were not opened or printed. Template files were read; their example placeholders are not live credentials.

## Executive summary

The repository is a multi-directory project, but the implemented runtime is currently the Next.js web application and NestJS API with PostgreSQL/Prisma. Web production build, web type-check, web lint, API TypeScript build, and validation of the API Prisma schema passed during this inspection. The web lint command reports seven `<img>` optimization warnings. The configured local database was not inspected or tested in this run, so migration status and database-backed integration results are **not verified here**.

The most urgent code/configuration concern is token exposure at the API boundary: login/registration/refresh controller methods set HttpOnly cookies but return response objects containing access and refresh tokens. This makes the tokens readable to any caller that can read the JSON response and undermines the web proxy’s cookie-only handling. Another high-priority inconsistency is the root `.env.example` documenting `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` while the API reads `JWT_SECRET`. There are two divergent Prisma schemas and two migration histories, and the root package manifest does not define a monorepo or root scripts.

## Repository architecture

| Area | Observed contents and status |
|---|---|
| `apps/web` | Next.js 14.2, React 18, TypeScript, Tailwind, App Router pages, browser components, and Next route handlers used as API proxies. |
| `apps/api` | NestJS 12, TypeScript, Prisma 6.19, PostgreSQL/PostGIS modules, REST controllers and services for auth, profiles, taxonomy, admin, jobs, messaging, notifications, and realtime. |
| `apps/api/prisma` | Operational-looking Prisma schema and 18 migration directories. Migration status was not queried in this run. |
| Root `prisma` | A second Prisma schema and four migration directories; schema hash differs from `apps/api/prisma/schema.prisma`. |
| `apps/mobile` | README only; no Flutter/Dart implementation found. |
| `services/ai` | README only; no Python implementation or service configuration found. |
| `infrastructure` | README only; no Docker Compose, Dockerfile, Nginx, Redis, or storage configuration found. |
| `database`, `docs`, `scripts`, `src` | Database/docs/scripts README and specifications, plus a small root `src/types` area; no root orchestration was found. |

## Existing functionality

**Verified in source (not all workflows were executed):**

- Worker/employer registration, CNIC/password login, session-bound JWT access tokens, opaque hashed refresh tokens, refresh rotation/reuse detection, logout, password reset, and email verification logic.
- Argon2id password handling, account status checks, role/ownership guards, DTO validation, throttling, Helmet, CORS configuration, and HttpOnly auth cookies.
- Worker profile, skills, experience, qualifications, availability, portfolio, preferences and address endpoints; employer profile/preferences/address endpoints; public profile reads; taxonomy reads.
- General profile/avatar operations, password/email/phone changes, session management, notification/privacy preferences, and deactivation/deletion request endpoints.
- Admin overview/user-list endpoints; job/application/hiring, notification, messaging and realtime source modules/controllers are present.
- Web pages for public landing, authentication/recovery, profiles, admin user overview, worker/employer dashboards and marketplace-related screens.

**Not established as complete workflows:** matching/XAI implementation, verification evidence workflow, full moderation/complaint workflow, payment, mobile, camera/vision AI, attendance/geofencing and offline sync. Several web areas may have screens/routes without complete production workflow coverage. Source presence alone is not proof of end-to-end functionality.

## Configuration inconsistencies and risks

### P0 — Security or blocking configuration

1. **Auth response token exposure (verified in source).** `AuthController` sets access/refresh cookies and returns `AuthTokensResponse`/`TokenRefreshResponse`, interfaces that contain raw `accessToken` and `refreshToken`. Registration and login Next route handlers destructure tokens out before returning browser JSON, but direct API clients still receive them in JSON. Ensure token-bearing controller results are never serialized to callers; retain cookie delivery as the supported browser path and explicitly define any non-browser contract.
2. **Root environment template uses unrecognized JWT variable names (verified).** Root `.env.example` documents `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`; API auth modules, strategy, token service, and email service read `JWT_SECRET`. `apps/api/.env.example` does document `JWT_SECRET`. A developer following only the root template can configure secrets the API ignores and fail startup.
3. **Development reset/verification links contain bearer tokens (verified in source).** They are returned only when `NODE_ENV=development` and `AUTH_DEV_EMAIL_LINKS=true`, with production email delivery absent. Keep this restricted to isolated local development and avoid shared logs/screenshots; add a real mail provider before shared/production use.

### P1 — Reliability and consistency

1. **API URL contract varies by call path (verified).** Browser/client code uses `NEXT_PUBLIC_API_URL`; server route handlers prefer `BACKEND_INTERNAL_URL`, then `NEXT_PUBLIC_API_URL`, then localhost. `.env.example` documents both. Nest has no `setGlobalPrefix`, so current source routes are base paths such as `/auth` and `/jobs`; any configured `/api/v1` suffix would be incompatible unless an external proxy supplies it.
2. **Three environment templates are not aligned (verified).** Root and API examples differ in JWT variable names and database assumptions; the root example describes Neon while the API README describes local PostgreSQL/PostGIS. No actual `.env` values were viewed, so runtime values and deployment behavior are unknown.
3. **Cookies are issued at both API and Next proxy layers (verified).** Next handlers set cookies after receiving API JSON; API controllers also set cookies. The proxy fetch does not forward the upstream `Set-Cookie` header, which reduces duplicate-cookie risk for proxied flows, but direct API and browser proxy behavior should be documented and tested consistently. Cookie `secure` depends on `NODE_ENV`; deployment must use HTTPS and production mode.
4. **Refresh endpoint is public but tightly rate-limited only by global throttle (verified).** Login/register/reset routes have explicit route throttles; refresh has no route-specific `@Throttle`. Consider a specific limit and verify cookie/body behavior.
5. **Local avatar persistence (documented/source evidence).** API creates an `uploads` directory under process working directory and serves it statically. There is no durable storage/volume definition in infrastructure.
6. **No root workspace or CI orchestration (verified).** Root `package.json` contains only a Prisma client dependency. Web and API have independent manifests/lockfiles; no CI workflow or Docker runtime files were found.

### P2 — Code quality and maintainability

1. API `tsconfig.json` disables several strict checks (`noImplicitAny: false`, `strictNullChecks: false`, and other checks), while web TypeScript strict mode is enabled.
2. Web lint completes but reports seven `@next/next/no-img-element` warnings in profile, messaging, avatar and dropdown components.
3. API package scripts are custom DB-backed executable checks, not a standard Jest/Vitest suite. Build is TypeScript compilation; there is no API lint script/configuration found.
4. No root test/build command or CI workflow was found. Dependency manifests and lockfiles have uncommitted edits and should be preserved during remediation.

## Database and Prisma findings

- `apps/api/prisma/schema.prisma` and root `prisma/schema.prisma` have different SHA-256 hashes (verified); the API schema has 18 migration directories while root has four.
- API migrations include two migration directories with the same timestamp prefix `20261119120000` (verified by directory names). Prisma CLI validation accepts the API schema; migration ordering/status against the live database was not run.
- Root `.env.example` uses `DIRECT_URL`, while the inspected API schema should be treated as the operational schema only after confirming its datasource configuration. Schema drift and independent histories make it unclear which schema is canonical for fresh setup/deployment.
- API schema validation passed. Validation of the root schema did not produce a completed result within the available command window; mark it **not verified**, not failed.
- Prior audit `docs/PROJECT_AUDIT.md` dated 2026-12-01 reports 12 migrations applied and successful DB-backed checks at that time. That is historical evidence only and does not establish current DB state.

## Authentication, cookies, and token logging

- API requires `JWT_SECRET` of at least 32 characters during auth module/strategy/service initialization; access token defaults to 15 minutes and refresh session lifetime is seven days in code.
- Refresh token values are hashed for persistence and refresh reuse revokes all sessions (source inspected).
- Web login proxy sets HttpOnly access/refresh cookies and an HttpOnly role cookie. Middleware reads the role cookie to route pages; it is client-cookie state and must not be treated as the authorization boundary. API guards remain authoritative.
- `rg` search of API source found no `console.log`/logger statements that print token variables. Auth token references are in issuance/response logic and hashed persistence. Test scripts contain ordinary progress output; test fixtures were not treated as production token logging.
- Development email links include raw reset/verification tokens as query parameters by design and are returned in API response only with the explicit local-development flag. This is sensitive data exposure by design, bounded by that flag.
- The API returns raw auth tokens in JSON as noted under P0; this is the main verified token exposure.

## Missing development tools

- No root workspace/orchestration scripts, CI workflow, Docker Compose, Dockerfiles, lint configuration for API, or conventional API unit-test runner was found.
- Web ESLint configuration exists and lint dependencies are installed in the current working environment; lint ran successfully with warnings.
- `apps/api` has no dedicated lint or type-check script; `npm run build` invokes `tsc` and is the available compilation check.
- No Flutter or Python toolchain manifests/source were found in their respective app/service folders.

## Existing test coverage

| Check or suite | Inspection result |
|---|---|
| API `npm.cmd run build` | **Passed** (`tsc`, exit 0). |
| Web `npm.cmd run type-check` | **Passed** (`tsc --noEmit`, exit 0). |
| Web `npm.cmd run lint` | **Passed with warnings**; seven `<img>` optimization warnings. |
| Web `npm.cmd run build` | **Passed**; generated 38 static pages and completed route/build output (exit 0). Webpack printed cache snapshot warnings during build. |
| API Prisma `npx.cmd prisma validate --schema prisma/schema.prisma` | **Passed** (API schema valid). CLI printed “Environment variables loaded from .env”; no values were printed or inspected. |
| Root Prisma validation | **Not verified**; command did not complete within the available window and was stopped. |
| Auth/profile/database-backed test scripts | **Not run** in this audit to avoid writing test fixtures to the configured database. Historical results are documented in the dated audit only. |
| Prisma migration status | **Not run**; current database state is unverified. |

## Modified files to preserve

`git status --short` at inspection start showed these tracked modifications. They were not edited, reset, or staged by this audit:

- `apps/api/package-lock.json`
- `apps/api/package.json`
- `apps/api/src/jobs/jobs.service.ts`
- `apps/api/src/test-notifications-messaging.ts`
- `apps/web/package-lock.json`
- `apps/web/package.json`
- `apps/web/src/app/login/page.tsx`
- `apps/web/src/app/register/page.tsx`

No untracked files were reported at inspection start. The report file itself is newly created by this task and will appear as untracked until added by the repository owner.

## Prioritized recommended fixes

1. **P0:** Stop returning raw access/refresh tokens in API JSON responses while preserving the intended cookie flow; add regression coverage for direct API and Next proxy responses.
2. **P0:** Align the root environment template to the API’s actual `JWT_SECRET` contract (or implement a deliberate, documented multi-secret design); add startup validation for all required configuration.
3. **P0:** Restrict development auth links to isolated local use and introduce a production email provider before enabling account recovery/verification for real users.
4. **P1:** Choose and document one API URL contract and one canonical Prisma schema/migration history. Resolve the two same-prefix migrations only with a reviewed migration plan; do not rewrite applied migration history casually.
5. **P1:** Add a safe, repeatable baseline CI pipeline for API build, web type-check/lint/build, Prisma validation and migration checks against an isolated test database.
6. **P1:** Define durable avatar storage and production deployment configuration; verify CORS, cookie, proxy and TLS behavior in a deployed-like environment.
7. **P1:** Add route-specific refresh throttling and end-to-end tests for cookie rotation, logout, reset and role authorization.
8. **P2:** Tighten API TypeScript compiler options incrementally and add an API lint/test runner without rewriting existing modules.
9. **P2:** Address the seven web image lint warnings and keep demo content visibly identified as demo data.

## Exact baseline commands and results

Commands below were run from the stated working directories. No environment file contents were printed. Parallel checks may have run concurrently.

| Working directory | Exact command | Result |
|---|---|---|
| Repository root | `npm.cmd run` | Exit 0; root manifest exposes no scripts (npm displayed package lifecycle information under the workspace context). |
| `apps/api` | `npm.cmd run` | Exit 0; listed API build, DB/auth/profile/jobs/notifications-messaging checks, seed and Prisma scripts. |
| `apps/web` | `npm.cmd run` | Exit 0; listed dev/build/start/lint/type-check scripts. |
| `apps/api` | `npm.cmd run build` | Exit 0. |
| `apps/web` | `npm.cmd run type-check` | Exit 0. |
| `apps/web` | `npm.cmd run lint` | Exit 0; seven `<img>` warnings. |
| `apps/web` | `npm.cmd run build` | Exit 0; production build completed, 38 static pages generated; webpack cache snapshot warnings. |
| `apps/api` | `npx.cmd prisma validate --schema prisma/schema.prisma` | Exit 0; schema valid. |
| Repository root | `npx.cmd prisma validate --schema prisma/schema.prisma` | Timed out without output; stopped. Root schema validation is unverified. |

`git status --short`, repository file enumeration (excluding `node_modules` and environment files), targeted `rg` searches, schema hashes, migration directory counts and source reads were also performed. Database-dependent scripts and `prisma migrate status` were intentionally not run, so current database state and integration-test results remain unverified.

## Verified findings versus assumptions

- **Verified:** source declarations, manifest scripts/dependencies, URL/env variable names, schema hash divergence, migration directory counts/prefixes, Git changes, and the command results in this report.
- **Not verified:** current database connectivity/state, whether deployed runtime env values align, behavior under production proxy/TLS, full end-to-end correctness of routes, and historical audit results after their recorded date.
- **Assumptions avoided:** schema presence is not counted as a finished feature; a successful compile/build is not treated as proof of application correctness; example environment placeholders are not treated as real secrets.
