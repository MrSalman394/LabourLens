ALTER TABLE "worker_profiles"
  ADD COLUMN "expected_wage_project_minor" BIGINT,
  ADD COLUMN "preferences" JSONB;

ALTER TABLE "addresses"
  ADD COLUMN "location_consent" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX "addresses_location_consent_idx" ON "addresses"("location_consent");
