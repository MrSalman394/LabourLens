-- AlterTable
ALTER TABLE "users" 
ADD COLUMN IF NOT EXISTS "phone" VARCHAR(32),
ADD COLUMN IF NOT EXISTS "bio" TEXT,
ADD COLUMN IF NOT EXISTS "privacy_settings" JSONB,
ADD COLUMN IF NOT EXISTS "notification_preferences" JSONB,
ADD COLUMN IF NOT EXISTS "moderator_meta" JSONB,
ADD COLUMN IF NOT EXISTS "account_deletion_requested_at" TIMESTAMPTZ(6),
ADD COLUMN IF NOT EXISTS "deletion_reason" TEXT;
