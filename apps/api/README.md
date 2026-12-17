# LabourLens Backend API

NestJS backend API service for LabourLens.

## Overview
Core REST and WebSocket API service managing authentication, business logic, integrations, and communication between web, mobile, and AI services.

## Tech Stack
- NestJS
- Node.js & TypeScript
- Prisma ORM
- Local PostgreSQL (`labourlens_db`) with PostGIS for development; Neon PostgreSQL is the planned production target

## Database setup

1. Create the `labourlens_db` database in your local PostgreSQL installation and ensure PostGIS is installed.
2. Copy `.env.example` to `.env` in this directory and replace the placeholder username/password in `DATABASE_URL`.
3. Install dependencies with `npm install`.
4. Apply the initial migration with `npx prisma migrate dev` and generate the client with `npx prisma generate`.
5. Verify PostGIS with `psql $env:DATABASE_URL -c "SELECT PostGIS_Full_Version();"` in PowerShell (or pass the connection URL using your shell's quoting syntax).

Never put a real connection string in source control. `.env` is ignored by Git. Use the same Prisma migration history and a deployment-specific `DATABASE_URL` when moving to Neon.

## Administrator provisioning

Public registration cannot assign the administrator role. Provision administrators only through the private API CLI after configuring `ADMIN_CNIC`, `ADMIN_NAME`, `ADMIN_PHONE` (optional), and `ADMIN_PASSWORD` in a secure process environment or secrets manager. Then build the API and run `npm run seed:admin`.

The CLI hashes passwords with Argon2id, stores the CNIC as a normalized string, and refuses to modify an existing account. Admin sign-in uses CNIC and password. It does not set identity evidence as verified; CNIC by itself is not proof of identity. Never put real provisioning values in source control or command arguments. CNIC values are masked in API responses, but the current database stores normalized CNIC values as plaintext; use encrypted database storage and tightly restricted access, and plan field-level encryption before handling production identity data.

## Authentication and local email links

Worker and employer registration require a name, Pakistani CNIC, phone, email, password confirmation, and accepted terms. Public registration assigns only the selected worker or employer role. Passwords use Argon2id. Access tokens are bound to database sessions; logout, password changes, refresh rotation and session revocation invalidate the relevant sessions. Login, registration, reset and verification endpoints have tighter rate limits than the global API limit.

Set `JWT_SECRET` to a unique value of at least 32 characters. The API fails to start when it is missing or too short; there is no fallback key. Access and refresh tokens are sent through HttpOnly cookies for browser use.

No SMTP transport is implemented yet. For local development only, set `NODE_ENV=development` and `AUTH_DEV_EMAIL_LINKS=true` in `apps/api/.env`; the UI then displays a time-limited local verification or reset link. These links are returned only in development and only when the flag is explicitly enabled. Keep this option off in shared environments. Production email delivery needs a real provider integration; production endpoints never return tokens or links.

Password-reset tokens are stored as SHA-256 hashes, expire after 15 minutes, are single-use under concurrent requests, and reset password confirmation is checked by the API. Email verification uses a signed, expiring token. Email verification currently marks the email identity but does not require verification before login.

## Self-service account profile

Authenticated users of all four roles can update their own display name, preferred language, and HTTPS profile image URL through `PATCH /auth/profile`, and change their password through `POST /auth/change-password`. Password changes require the current password, use Argon2id, write a privacy-safe audit event, revoke sessions, and invalidate access tokens. Profile endpoints also provide email/phone changes with current-password checks. CNIC and phone are masked in profile responses. Profile images remain URL-backed in the account profile endpoint; a separate local avatar endpoint exists, but no durable object-storage service is configured.

### Marketplace test accounts

For local development only, build the API and run `npm run seed:marketplace-users`. The command locates the sole existing administrator with a CNIC (or uses `ADMIN_CNIC` to select one), then creates missing employer, worker, and moderator test accounts with the base CNIC's last digit changed to `8`, `9`, and `6`, respectively. They use the existing administrator password. When `ADMIN_PASSWORD` is configured, the command creates fresh Argon2id hashes; otherwise it reuses the administrator's existing encoded hash. It never modifies occupied CNICs, creates role/profile records transactionally, and does not mark identity evidence as verified. Keep these shared-password test accounts out of production.

