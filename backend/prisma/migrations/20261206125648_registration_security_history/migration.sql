BEGIN;

ALTER TABLE "registration_verifications"
ADD COLUMN "used_otp_hashes" TEXT[] NOT NULL
DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "registration_rate_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key_hash" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registration_rate_events_pkey"
        PRIMARY KEY ("id"),

    CONSTRAINT "chk_registration_rate_event_key"
        CHECK ("key_hash" ~ '^[a-f0-9]{64}$')
);

CREATE INDEX "idx_registration_rate_events_key_time"
ON "registration_rate_events" (
    "key_hash",
    "occurred_at"
);

CREATE INDEX "idx_registration_rate_events_time"
ON "registration_rate_events" ("occurred_at");

COMMIT;