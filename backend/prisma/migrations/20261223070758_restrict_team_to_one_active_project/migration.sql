CREATE UNIQUE INDEX "uq_projects_active_team"
ON "projects" ("owning_team_id")
WHERE "owning_team_id" IS NOT NULL
  AND "archived_at" IS NULL;
