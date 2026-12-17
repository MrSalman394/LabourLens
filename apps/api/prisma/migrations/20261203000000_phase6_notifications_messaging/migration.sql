-- Phase 6: Notifications and Messaging schema updates

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'APPLICATION_STATUS_CHANGED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'INTERVIEW_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'APPLICATION_REJECTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'HIRE_PROPOSED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'HIRE_DECLINED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'JOB_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COMPLAINT_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'VERIFICATION_STATUS_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ACCOUNT_SECURITY_ALERT';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ACCOUNT_UPDATED';

ALTER TABLE "conversations"
  ADD COLUMN IF NOT EXISTS "job_application_id" UUID,
  ADD COLUMN IF NOT EXISTS "last_message_at" TIMESTAMPTZ(6);

CREATE INDEX IF NOT EXISTS "conversations_job_application_id_idx" ON "conversations"("job_application_id");
CREATE INDEX IF NOT EXISTS "conversations_last_message_at_idx" ON "conversations"("last_message_at" DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'conversations_job_application_id_fkey'
  ) THEN
    ALTER TABLE "conversations"
      ADD CONSTRAINT "conversations_job_application_id_fkey"
      FOREIGN KEY ("job_application_id") REFERENCES "job_applications"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "complaints"
  ADD COLUMN IF NOT EXISTS "conversation_id" UUID,
  ADD COLUMN IF NOT EXISTS "message_id" UUID;

CREATE INDEX IF NOT EXISTS "complaints_conversation_id_idx" ON "complaints"("conversation_id");
