-- Shared avatar URL for roles without a dedicated profile table (Admin and Moderator).
-- Employer/Worker profile image URLs remain in their existing role-specific records.
ALTER TABLE "users"
  ADD COLUMN "profile_picture_url" TEXT;
