
BEGIN;

-- Create registration verification table
CREATE TABLE "registration_verifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "otp_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "send_count" INTEGER NOT NULL DEFAULT 1,
    "send_window_started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_sent_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registration_verifications_pkey"
        PRIMARY KEY ("id")
);

-- Prevent duplicate registration challenges
CREATE UNIQUE INDEX "registration_verifications_email_key"
ON "registration_verifications"("email");

-- Support expired registration cleanup
CREATE INDEX "idx_registration_verifications_expires_at"
ON "registration_verifications"("expires_at");

-- Enforce registration security constraints
ALTER TABLE "registration_verifications"

ADD CONSTRAINT "chk_registration_email_domain"
CHECK (
    "email" = lower(btrim("email"))
    AND char_length("email") <= 254
    AND "email" ~ '^[^@[:space:]]+@inspiria[.]edu[.]in$'
),

ADD CONSTRAINT "chk_registration_name"
CHECK (
    char_length(btrim("name")) BETWEEN 1 AND 100
),

ADD CONSTRAINT "chk_registration_password_hash"
CHECK (
    "password_hash" LIKE '$argon2id$%'
),

ADD CONSTRAINT "chk_registration_otp_hash"
CHECK (
    "otp_hash" ~ '^[a-f0-9]{64}$'
),

ADD CONSTRAINT "chk_registration_failed_attempts"
CHECK (
    "failed_attempts" BETWEEN 0 AND 5
),

ADD CONSTRAINT "chk_registration_send_count"
CHECK (
    "send_count" BETWEEN 1 AND 5
),

ADD CONSTRAINT "chk_registration_otp_expiry"
CHECK (
    "expires_at" > "last_sent_at"
),

ADD CONSTRAINT "chk_registration_send_window"
CHECK (
    "last_sent_at" >= "send_window_started_at"
);

COMMIT;
