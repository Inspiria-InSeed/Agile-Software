-- A student may have at most one membership across all teams.
-- If duplicates exist, index creation fails; no memberships are deleted.
BEGIN;

CREATE UNIQUE INDEX "uq_team_memberships_user_id"
ON "team_memberships"("user_id");

-- The unique index also supports lookups by user_id.
DROP INDEX "idx_team_memberships_user_id";

COMMIT;
