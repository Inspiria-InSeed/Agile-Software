
BEGIN;

-- Ensure no pending registrations are lost
LOCK TABLE "registration_verifications" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "registration_verifications") THEN
        RAISE EXCEPTION 'OTP table is not empty. Migration aborted.';
    END IF;
END;
$$;

-- Remove unused OTP table
DROP TABLE "registration_verifications";

-- Add Google authentication support
ALTER TABLE "users"
ADD COLUMN "google_subject" TEXT,
ALTER COLUMN "password_hash" DROP NOT NULL;

-- Prevent duplicate Google account associations
CREATE UNIQUE INDEX "users_google_subject_key"
ON "users"("google_subject");

COMMIT;
