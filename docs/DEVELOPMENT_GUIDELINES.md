# LabourLens Development Guidelines

These conventions reflect the current Next.js/NestJS/Prisma stack. They are the baseline for new code and for gradual cleanup; do not rewrite working modules solely to match style.

## General rules

- Keep web code in `apps/web/src`, API code in `apps/api/src`, mobile code in `apps/mobile/lib`, AI service code in `services/ai`, and documentation in `docs`.
- Keep business logic in services, request/response handling in controllers/route handlers, and presentation in React components.
- Prefer small, focused changes. Document new routes, data models, environment settings and user-visible behavior.
- Do not commit secrets, real personal data, raw access/reset/verification tokens, or production data. Never paste `.env` contents into logs, issues or documentation.
- Label fictional/demo data visibly and isolate it from real user data. Do not return demo data as a fallback from production endpoints.

## Frontend conventions

- Use Next.js App Router and TypeScript. Prefer server components; use client components only for interactive state or browser APIs.
- Keep HTTP access in a typed API client or server route handler. Use one canonical backend base URL; private backend URLs must remain server-only.
- Type request and response payloads. Avoid `any`; represent API errors with a shared typed shape and handle loading, empty, success and failure states.
- Do not store access or refresh tokens in local/session storage. Keep authentication tokens HttpOnly; treat role hints in middleware/cookies as navigation hints only. The API remains the authorization boundary.
- Use semantic HTML, accessible labels, keyboard support and responsive Tailwind utilities. Reuse established components and `cn()` when present.
- Keep demo fixtures in clearly named demo-only modules and mark all displayed fictional people, jobs and scores as samples.

## API conventions

- Use NestJS controllers for HTTP contracts and injectable services for business logic. Use constructor dependency injection.
- Define DTOs with `class-validator` and `class-transformer`; keep the global whitelist/reject-unknown-fields behavior enabled.
- Use standard Nest exceptions and explicit HTTP status codes. Return sanitized response DTOs; never serialize Prisma user records directly.
- Require JWT and role/ownership checks for protected operations. Add authorization tests for both allowed and denied roles, including object ownership.
- Keep pagination, filtering and sort parameters documented and consistent between UI, DTO, service and API docs.
- Keep mutations auditable where they affect account, trust, safety or marketplace state. Make state transitions explicit and reject invalid transitions.
- Avoid logging CNIC, phone/email where unnecessary, passwords, cookies, tokens, document contents, or request bodies containing personal data.

## Database and Prisma conventions

- Use `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations` as the operational source of truth unless a reviewed architecture decision changes it. Do not independently edit the duplicate root schema/migration history.
- Make schema changes through Prisma migrations; review generated SQL, nullability, indexes, constraints, data migration behavior and rollback implications.
- Use transactions for multi-record state changes. Add database uniqueness/foreign-key constraints for invariants that must survive concurrent requests.
- Store monetary values in minor integer units with explicit currency. Store timestamps consistently and use soft deletion only where retention and query behavior are defined.
- Use PostGIS through parameterized SQL or supported Prisma extensions; never interpolate untrusted coordinate or identifier strings into SQL.
- Seed scripts must be repeatable, safe against overwriting existing production accounts, and clearly separated from production deployment.

## Security and privacy rules

- Require strong, independently configured secrets at startup outside local development; do not add code fallback secrets.
- Hash passwords with Argon2id. Store refresh/reset tokens as hashes where practical, expire them, rotate/revoke them, and never log raw values.
- Use HTTPS in deployed environments, Secure + HttpOnly + SameSite cookies, a consistent cookie contract, and CSRF defenses appropriate to cookie-authenticated mutations.
- Rate-limit login, account recovery, verification and other sensitive operations more strictly than ordinary reads. Return non-enumerating account-recovery responses.
- Minimize collection of CNIC, location and identity evidence. Mask personal identifiers in general responses; restrict access and retention for evidence and location data.
- Validate upload size, declared type and file signature; generate server-side names; avoid public serving of private verification documents. Define malware scanning and storage retention before accepting such files.
- Keep all authorization decisions on the API. Frontend middleware, hidden buttons and client-provided roles are not security controls.

## Testing requirements

- Before a change is complete, run the relevant type-check/build and tests. Do not claim an integration is verified by a compile-only check.
- Add unit tests for service rules and integration tests for API behavior, role/ownership boundaries, validation and database state transitions.
- Use a dedicated test database with non-sensitive fixtures. Never point destructive tests or seed scripts at production.
- For schema changes, run Prisma format/validate, generate the client, apply migrations to a clean test database, and check migration status.
- For web changes, run lint, TypeScript checking and production build. For API changes, run lint, TypeScript build and targeted integration scripts.
- Keep test output free of secrets and personal data. Avoid printing raw verification/reset tokens even in development test runs.

## Environment and local setup

- Keep safe placeholder names and descriptions in `.env.example`; never put actual credentials there.
- Use one documented variable per purpose, distinguish browser-public configuration (`NEXT_PUBLIC_*`) from server secrets, and verify every example name matches code.
- The current PowerShell environment may require `npm.cmd` rather than `npm` due to script execution policy.
- Document local PostgreSQL/PostGIS prerequisites and migration commands. The repository currently has no complete Docker Compose startup, so do not assume `docker compose up` works.
