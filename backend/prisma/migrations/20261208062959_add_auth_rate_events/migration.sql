-- CreateTable
CREATE TABLE "auth_rate_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key_hash" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_rate_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_auth_rate_events_key_time" ON "auth_rate_events"("key_hash", "occurred_at");

-- CreateIndex
CREATE INDEX "idx_auth_rate_events_time" ON "auth_rate_events"("occurred_at");
