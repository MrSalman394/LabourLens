# LabourLens Implementation Roadmap

This roadmap turns the audit findings into an ordered, reviewable plan. Treat the phases as gates: finish and verify prerequisites before starting dependent workflows. It does not imply those features already exist.

## Phase 0 — Stabilize the foundation

**Priority:** P0 · **Status:** Audit completed; fixes pending.

**Work:** Choose canonical API URL and schema/migration history; align frontend environment names and API prefix; standardize auth cookies; remove fallback JWT secrets and token logging; install/configure lint; add repeatable CI checks; record safe local setup.

**Dependencies:** None.

**Completion criteria:** Clean install/build/type/lint checks pass; API starts against documented local PostgreSQL/PostGIS setup; Prisma migration status/validation is reproducible; auth proxy routes reach the intended API base; missing/weak production secrets stop startup; no raw auth tokens are written to logs; CI runs web/API checks and Prisma validation.

## Phase 1 — Trustworthy accounts and identity

**Priority:** P0 · **Status:** Core backend exists; hardening and UI verification remain.

**Work:** Confirm registration/login/refresh/logout/email verification/password reset flows across web and API; standardize role assignment and account statuses; finish verified email/phone change workflows; test account recovery, session revocation and deactivation/deletion request language; add security-focused integration tests.

**Dependencies:** Phase 0.

**Completion criteria:** Each role can register/sign in/out and recover access; cookies and refresh rotation work through the browser proxy; role-boundary tests cover every protected route; sensitive values are masked; token lifecycle and email delivery are tested without logging secrets.

## Phase 2 — Worker/employer profiles and taxonomy

**Priority:** P0 · **Status:** API functionality exists; end-to-end UI and taxonomy seed reproducibility need review.

**Work:** Connect profile forms to typed APIs; handle validation/loading/failure states; verify profile completion and address privacy; seed categories/skills reproducibly; define evidence and verification status clearly.

**Dependencies:** Phase 1.

**Completion criteria:** Worker and employer can edit and retrieve persisted profiles; skills, experience, credentials, availability, preferences and addresses round-trip; public views redact private data; profile UI reflects saved data after reload.

## Phase 3 — Job marketplace lifecycle

**Priority:** P1 · **Status:** Schema only for core workflows.

**Work:** Implement job posting create/edit/publish/close, discovery filters, job details, applications, application state transitions, event history, employer shortlisting and hire confirmation. Replace demonstration cards with database-backed listings once endpoints are ready.

**Dependencies:** Phases 0–2; job and application API modules; taxonomy seed data.

**Completion criteria:** Employer and worker can complete the full job/application lifecycle; ownership and role checks protect every operation; state transitions are validated and auditable; empty/loading/error states replace fake production data; integration tests cover lifecycle and concurrent updates.

## Phase 4 — Explainable matching

**Priority:** P1 · **Status:** Schema/docs only; AI service absent.

**Work:** Specify a transparent deterministic baseline before ML; implement eligibility constraints and ranking factors; capture evidence source and bilingual explanations; expose candidate results and feedback; establish offline evaluation data and fairness review; only then consider a trained model/service.

**Dependencies:** Phases 2–3; stable worker/job data and explicit consent/data policy.

**Completion criteria:** Match endpoint returns reproducible ranked candidates with factor explanations and confidence caveats; mandatory requirements cannot be bypassed; evaluation metrics and fairness checks are documented; UI never presents sample scores as real results.

## Phase 5 — Trust, verification and moderation

**Priority:** P1 · **Status:** Schema only beyond profile privacy settings.

**Work:** Define evidence intake/storage/access/retention; implement verification queues and reviewer actions; implement complaint submission and case actions; add moderation audit records and role-specific screens.

**Dependencies:** Phases 0–3; privacy and data-retention policy; private storage design.

**Completion criteria:** Evidence is access-controlled and not publicly served; reviewers can record decisions and reasons; users can submit and track complaints; actions are audited; deletion/retention behavior is defined and tested.

## Phase 6 — Communication and operational notifications

**Priority:** P2 · **Status:** Schema only.

**Work:** Add conversations and messages tied to marketplace context; participant authorization; persisted notification inbox and read state; email delivery as a separate provider integration.

**Dependencies:** Phases 3 and 5; abuse/reporting and retention rules.

**Completion criteria:** Only conversation participants can read/write; delivery/read states persist; notification preferences are honored; failure/retry behavior is observable and tested.

## Phase 7 — Mobile field operations (optional project scope)

**Priority:** P2 · **Status:** Not implemented.

**Work:** Build Flutter app only after API contracts stabilize; profile and job flows first. If attendance remains in approved scope, separately specify geofence, location privacy, biometric device-local checks, offline queue conflict handling and consent.

**Dependencies:** Phases 0–3 and stable mobile API contracts; approved privacy/safety requirements.

**Completion criteria:** Android/iOS app builds; core authenticated flows work; offline behavior is tested if included; location is requested only for clearly explained user actions; no unsupported biometric or anti-spoofing claims.

## Phase 8 — AI vision and industrial safety (optional project scope)

**Priority:** P3 · **Status:** Not implemented and separate from the current domestic/skilled-worker marketplace product statement.

**Work:** Confirm scope with project stakeholders before development. If retained, create an isolated Python service, dataset/model evaluation plan, camera data policy, alert contracts, and deployment/hardware plan.

**Dependencies:** Explicit scope decision; privacy/legal review; dataset and infrastructure plan.

**Completion criteria:** Service is independently deployable; model metrics and limitations are reported; alert lifecycle is tested; camera access, storage and retention are controlled. Do not describe benchmark targets as achieved without measurements.

## Suggested immediate sequence

1. Close Phase 0 URL, schema, secret and cookie decisions.
2. Add reliable lint/CI and rerun baseline checks.
3. Complete Phase 1 integration coverage.
4. Finish Phase 2 UI/API round-trips.
5. Implement one vertical Phase 3 slice (create job → discover → apply → review) before expanding other marketplace concepts.

Avoid starting vision, attendance, payments or multiple marketplace modules in parallel with the core listing/application lifecycle.
