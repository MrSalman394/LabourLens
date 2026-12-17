# LabourLens Project Task Tracker

Status reflects source inspection and checks performed on 2026-12-01. `Blocked` means a task depends on earlier foundation or scope decisions; it does not mean work cannot proceed indefinitely.

| ID | Task | Priority | Status | Dependencies | Files / modules involved |
|---|---|---:|---|---|---|
| AUD-001 | Complete source/config/schema/security audit and document baseline | P0 | Complete | — | `docs/PROJECT_AUDIT.md` |
| AUD-002 | Set ordered phases and completion gates | P0 | Complete | AUD-001 | `docs/IMPLEMENTATION_ROADMAP.md` |
| AUD-003 | Establish coding, security and testing conventions | P0 | Complete | AUD-001 | `docs/DEVELOPMENT_GUIDELINES.md` |
| AUD-004 | Track prioritized implementation work | P0 | In progress | AUD-001 | `docs/PROJECT_TASK_TRACKER.md` |
| F0-001 | Choose canonical backend URL variable and align web callers/examples | P0 | Not started | — | `apps/web/.env.example`, `apps/web/src/lib/api.ts`, `apps/web/src/app/api/**`, `apps/api/src/main.ts` |
| F0-002 | Resolve API prefix/contract discrepancy (`/api/v1` vs no prefix) | P0 | Not started | F0-001 | `apps/api/src/main.ts`, `apps/web/src/app/api/**`, docs/API contracts, proxy config (not present) |
| F0-003 | Standardize one web/API auth cookie contract; remove duplicate token cookies | P0 | Not started | F0-001 | `apps/api/src/auth/auth.controller.ts`, `apps/web/src/app/api/auth/**`, `apps/api/src/auth/strategies/jwt.strategy.ts`, middleware |
| F0-004 | Remove fallback JWT secrets and raw development token logging | P0 | Not started | — | `apps/api/src/auth/services/token.service.ts`, `email.service.ts`, `jwt.strategy.ts`, startup config |
| F0-005 | Make root/API Prisma schema and migration ownership explicit; resolve drift safely | P0 | Not started | — | `prisma/schema.prisma`, `prisma/migrations/**`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/**` |
| F0-006 | Add ESLint and a real web lint config; define API lint/type-check commands | P1 | Not started | — | `apps/web/package.json`, `.eslintrc.json`, `apps/api/package.json`, TypeScript config |
| F0-007 | Add CI for web/API checks and Prisma validation | P1 | Not started | F0-006 | New CI workflow, package scripts, Prisma config |
| F0-008 | Fix admin search query key mismatch (`search` vs `q`) | P1 | Not started | — | `apps/web/src/lib/api.ts`, `apps/api/src/admin/dto/list-admin-users.dto.ts`, `admin.service.ts` |
| F1-001 | Complete auth browser integration coverage and verify session UX | P0 | Partial; API tests pass | F0-001–004 | `apps/web/src/app/api/auth/**`, `apps/web/src/lib/api.ts`, API auth module/tests |
| F1-002 | Test email/phone changes, deletion request, account/session edge cases | P1 | Partial; endpoints exist | F1-001 | `apps/api/src/profile/**`, profile UI, `test-profile-system.ts` |
| F2-001 | Finish connected worker/employer profile round-trip UX | P1 | Partial; endpoints exist | F1-001 | `apps/web/src/app/profile`, `apps/web/src/components/profile/**`, API profile services |
| F2-002 | Make taxonomy seed and public skill browsing reproducible | P1 | API reads exist; web discovery is demo | F0-005 | `apps/api/src/seed-taxonomy.ts`, taxonomy controller/service, landing/discovery UI |
| F3-001 | Implement job posting create/edit/publish/close endpoints and UI | P1 | Not implemented; schema only | F2-001 | Prisma job models; new API job module; employer dashboard/forms |
| F3-002 | Implement job discovery and detail views from real data | P1 | Demo only | F3-001 | New API job reads; worker dashboard/discovery routes |
| F3-003 | Implement applications, transitions, shortlist and hiring lifecycle | P1 | Not implemented; schema only | F3-001–002 | Prisma application/hire models; new API modules; dashboards |
| F4-001 | Define baseline matching factors, weights, eligibility and evaluation | P1 | Planned/schema only | F2-001, F3-001 | `docs/ai/**`, matching model/results schema, evaluation fixtures |
| F4-002 | Implement ranked match API and evidence-based explanations | P1 | Not implemented | F4-001 | New API matching module; optional future `services/ai`; match UI |
| F5-001 | Define private evidence storage, access and retention policy | P1 | Not implemented | Phase 0; stakeholder review | Security/privacy docs; storage configuration |
| F5-002 | Implement verification review and complaint moderation workflows | P1 | Not implemented; schema only | F5-001 | Prisma verification/complaint models; admin/moderator API/UI |
| F6-001 | Implement participant-secure messaging and notification inbox | P2 | Not implemented; schema only | F3-003, F5-002 | Prisma conversation/notification models; API and web screens |
| F7-001 | Confirm mobile scope and implement Flutter client if approved | P2 | No source implementation | Stable API contracts; scope decision | `apps/mobile/` |
| F8-001 | Decide whether industrial CCTV/PPE vision is in current FYP scope | P3 | No source implementation | Stakeholder decision | `PROJECT_OVERVIEW.md`, `services/ai/`, scope docs |

## Immediate order

1. F0-001 through F0-005 (URLs, cookies, secrets, schema ownership).
2. F0-006 through F0-008 (quality checks and simple integration bug).
3. F1 auth edge coverage and F2 profile/taxonomy workflows.
4. Deliver a complete F3 job-to-application vertical slice.
5. Start matching only after real job/profile data is available.
