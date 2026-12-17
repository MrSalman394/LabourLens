-- DropIndex
DROP INDEX "addresses_location_consent_idx";

-- AlterTable
ALTER TABLE "job_postings" ADD COLUMN     "required_experience_months" INTEGER NOT NULL DEFAULT 0;
