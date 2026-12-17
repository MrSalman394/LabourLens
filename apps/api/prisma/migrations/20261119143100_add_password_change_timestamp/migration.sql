-- Lets JWT authentication reject access tokens issued before a password change.
ALTER TABLE "users"
  ADD COLUMN "password_changed_at" TIMESTAMPTZ(6);
