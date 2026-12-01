-- Initial application schema: 23 models + approved SQL-only constraints.
-- Preserve the previous applied migration unchanged.
BEGIN;

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "global_role" TEXT NOT NULL DEFAULT 'STUDENT',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "refresh_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "leader_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_memberships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "team_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL DEFAULT 'SCRUM',
    "owning_team_id" UUID NOT NULL,
    "start_date" DATE,
    "deadline" DATE,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_change_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "requested_by" UUID NOT NULL,
    "changes" JSONB NOT NULL DEFAULT '{}',
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_issue_counters" (
    "project_id" UUID NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "project_issue_counters_pkey" PRIMARY KEY ("project_id")
);

-- CreateTable
CREATE TABLE "issues" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "issue_number" INTEGER NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'TASK',
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assignee_id" UUID,
    "parent_epic_id" UUID,
    "fix_version_id" UUID,
    "story_points" INTEGER,
    "due_date" DATE,
    "bug_details" JSONB,
    "backlog_rank" TEXT,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_dependencies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "source_issue_id" UUID NOT NULL,
    "target_issue_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_dependencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sprints" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "planned_start_date" DATE,
    "planned_end_date" DATE,
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sprints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sprint_issues" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sprint_id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "committed" BOOLEAN NOT NULL DEFAULT true,
    "added_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMPTZ(6),

    CONSTRAINT "sprint_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sprint_completion_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sprint_id" UUID NOT NULL,
    "committed_points" INTEGER NOT NULL DEFAULT 0,
    "completed_points" INTEGER NOT NULL DEFAULT 0,
    "remaining_points" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sprint_completion_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sprint_issue_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "snapshot_id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "final_status" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "completed" BOOLEAN NOT NULL,
    "committed" BOOLEAN NOT NULL,

    CONSTRAINT "sprint_issue_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "issue_id" UUID NOT NULL,
    "submitter_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(6),

    CONSTRAINT "issue_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_releases" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "planned_date" DATE,
    "released_date" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_releases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "objectives" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "owner_id" UUID,
    "target_date" DATE,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "objectives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "key_results" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "objective_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "start_value" DECIMAL NOT NULL DEFAULT 0,
    "current_value" DECIMAL NOT NULL DEFAULT 0,
    "target_value" DECIMAL NOT NULL,
    "unit" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "key_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roadmap_milestones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "target_date" DATE,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "epic_id" UUID,
    "release_id" UUID,
    "accepted_by" UUID,
    "decision_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roadmap_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "issue_review_id" UUID,
    "milestone_id" UUID,
    "storage_key" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "media_type" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "checksum" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "recipient_id" UUID NOT NULL,
    "project_id" UUID,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Untitled Rule',
    "event_type" TEXT NOT NULL,
    "conditions" JSONB NOT NULL DEFAULT '{}',
    "action" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_executions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "rule_id" UUID NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "ran_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_executions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "idx_auth_sessions_user_id" ON "auth_sessions"("user_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_actor_id" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_target" ON "audit_logs"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "idx_teams_leader_id" ON "teams"("leader_id");

-- CreateIndex
CREATE INDEX "idx_team_memberships_user_id" ON "team_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_team_memberships_team_user" ON "team_memberships"("team_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_key_key" ON "projects"("key");

-- CreateIndex
CREATE INDEX "idx_projects_owning_team_id" ON "projects"("owning_team_id");

-- CreateIndex
CREATE INDEX "idx_project_change_requests_project_status" ON "project_change_requests"("project_id", "status");

-- CreateIndex
CREATE INDEX "idx_project_change_requests_requested_by" ON "project_change_requests"("requested_by");

-- CreateIndex
CREATE INDEX "idx_project_change_requests_decided_by" ON "project_change_requests"("decided_by");

-- CreateIndex
CREATE INDEX "idx_issues_project_status" ON "issues"("project_id", "status");

-- CreateIndex
CREATE INDEX "idx_issues_assignee_id" ON "issues"("assignee_id");

-- CreateIndex
CREATE INDEX "idx_issues_parent_epic_id" ON "issues"("parent_epic_id");

-- CreateIndex
CREATE INDEX "idx_issues_fix_version_id" ON "issues"("fix_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_issues_project_number" ON "issues"("project_id", "issue_number");

-- CreateIndex
CREATE INDEX "idx_issue_dependencies_target_issue_id" ON "issue_dependencies"("target_issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_issue_dependencies_edge" ON "issue_dependencies"("source_issue_id", "target_issue_id", "type");

-- CreateIndex
CREATE INDEX "idx_sprints_project_status" ON "sprints"("project_id", "status");

-- CreateIndex
CREATE INDEX "idx_sprint_issues_sprint_id" ON "sprint_issues"("sprint_id");

-- CreateIndex
CREATE INDEX "idx_sprint_issues_issue_id" ON "sprint_issues"("issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "sprint_completion_snapshots_sprint_id_key" ON "sprint_completion_snapshots"("sprint_id");

-- CreateIndex
CREATE INDEX "idx_sprint_issue_snapshots_issue_id" ON "sprint_issue_snapshots"("issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sprint_issue_snapshots_snapshot_issue" ON "sprint_issue_snapshots"("snapshot_id", "issue_id");

-- CreateIndex
CREATE INDEX "idx_issue_reviews_issue_id" ON "issue_reviews"("issue_id");

-- CreateIndex
CREATE INDEX "idx_issue_reviews_submitter_id" ON "issue_reviews"("submitter_id");

-- CreateIndex
CREATE INDEX "idx_issue_reviews_reviewer_id" ON "issue_reviews"("reviewer_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_project_releases_project_version" ON "project_releases"("project_id", "version");

-- CreateIndex
CREATE INDEX "idx_objectives_project_id" ON "objectives"("project_id");

-- CreateIndex
CREATE INDEX "idx_objectives_owner_id" ON "objectives"("owner_id");

-- CreateIndex
CREATE INDEX "idx_key_results_objective_id" ON "key_results"("objective_id");

-- CreateIndex
CREATE INDEX "idx_roadmap_milestones_project_id" ON "roadmap_milestones"("project_id");

-- CreateIndex
CREATE INDEX "idx_roadmap_milestones_epic_id" ON "roadmap_milestones"("epic_id");

-- CreateIndex
CREATE INDEX "idx_roadmap_milestones_release_id" ON "roadmap_milestones"("release_id");

-- CreateIndex
CREATE INDEX "idx_roadmap_milestones_accepted_by" ON "roadmap_milestones"("accepted_by");

-- CreateIndex
CREATE INDEX "idx_project_documents_project_id" ON "project_documents"("project_id");

-- CreateIndex
CREATE INDEX "idx_project_documents_uploaded_by" ON "project_documents"("uploaded_by");

-- CreateIndex
CREATE INDEX "idx_project_documents_issue_review_id" ON "project_documents"("issue_review_id");

-- CreateIndex
CREATE INDEX "idx_project_documents_milestone_id" ON "project_documents"("milestone_id");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_idempotency_key_key" ON "notifications"("idempotency_key");

-- CreateIndex
CREATE INDEX "idx_notifications_recipient_created_at" ON "notifications"("recipient_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_notifications_project_id" ON "notifications"("project_id");

-- CreateIndex
CREATE INDEX "idx_automation_rules_project_id" ON "automation_rules"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "automation_executions_idempotency_key_key" ON "automation_executions"("idempotency_key");

-- CreateIndex
CREATE INDEX "idx_automation_executions_rule_id" ON "automation_executions"("rule_id");

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_leader_id_fkey" FOREIGN KEY ("leader_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "team_memberships" ADD CONSTRAINT "team_memberships_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "team_memberships" ADD CONSTRAINT "team_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_owning_team_id_fkey" FOREIGN KEY ("owning_team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_change_requests" ADD CONSTRAINT "project_change_requests_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_change_requests" ADD CONSTRAINT "project_change_requests_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_change_requests" ADD CONSTRAINT "project_change_requests_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_issue_counters" ADD CONSTRAINT "project_issue_counters_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_parent_epic_id_fkey" FOREIGN KEY ("parent_epic_id") REFERENCES "issues"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "fk_issues_fix_version" FOREIGN KEY ("fix_version_id") REFERENCES "project_releases"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issue_dependencies" ADD CONSTRAINT "issue_dependencies_source_issue_id_fkey" FOREIGN KEY ("source_issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issue_dependencies" ADD CONSTRAINT "issue_dependencies_target_issue_id_fkey" FOREIGN KEY ("target_issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sprint_issues" ADD CONSTRAINT "sprint_issues_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprints"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sprint_issues" ADD CONSTRAINT "sprint_issues_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sprint_completion_snapshots" ADD CONSTRAINT "sprint_completion_snapshots_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprints"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sprint_issue_snapshots" ADD CONSTRAINT "sprint_issue_snapshots_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "sprint_completion_snapshots"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sprint_issue_snapshots" ADD CONSTRAINT "sprint_issue_snapshots_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issue_reviews" ADD CONSTRAINT "issue_reviews_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issue_reviews" ADD CONSTRAINT "issue_reviews_submitter_id_fkey" FOREIGN KEY ("submitter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "issue_reviews" ADD CONSTRAINT "issue_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_releases" ADD CONSTRAINT "project_releases_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "objectives" ADD CONSTRAINT "objectives_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "objectives" ADD CONSTRAINT "objectives_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "key_results" ADD CONSTRAINT "key_results_objective_id_fkey" FOREIGN KEY ("objective_id") REFERENCES "objectives"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "roadmap_milestones" ADD CONSTRAINT "roadmap_milestones_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "roadmap_milestones" ADD CONSTRAINT "roadmap_milestones_epic_id_fkey" FOREIGN KEY ("epic_id") REFERENCES "issues"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "roadmap_milestones" ADD CONSTRAINT "roadmap_milestones_release_id_fkey" FOREIGN KEY ("release_id") REFERENCES "project_releases"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "roadmap_milestones" ADD CONSTRAINT "roadmap_milestones_accepted_by_fkey" FOREIGN KEY ("accepted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_documents" ADD CONSTRAINT "project_documents_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_documents" ADD CONSTRAINT "project_documents_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_documents" ADD CONSTRAINT "project_documents_issue_review_id_fkey" FOREIGN KEY ("issue_review_id") REFERENCES "issue_reviews"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "project_documents" ADD CONSTRAINT "project_documents_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "roadmap_milestones"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "automation_rules" ADD CONSTRAINT "automation_rules_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "automation_executions" ADD CONSTRAINT "automation_executions_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "automation_rules"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ============================================================================
-- Approved v1 PostgreSQL-specific rules (D01-D13)
-- Agile_Database_and_Prisma_Specification.pdf, sections 09-10.
-- This is part of the NEW, unapplied migration, not a separate manual SQL run.
-- Backend transaction rules and environment-specific runtime grants are separate.
-- ============================================================================

-- Identity and project normalization (D09). Ordinary unique indexes above
-- enforce uniqueness because stored values must already be normalized.
ALTER TABLE "users"
    ADD CONSTRAINT "chk_users_email_normalized"
    CHECK ("email" <> '' AND "email" = lower(btrim("email"))
           AND "email" !~ '[[:space:]]');

ALTER TABLE "projects"
    ADD CONSTRAINT "chk_projects_key_normalized"
        CHECK ("key" <> '' AND "key" = upper(btrim("key"))
               AND "key" !~ '[[:space:]]'),
    ADD CONSTRAINT "chk_projects_type"
        CHECK ("type" IN ('SCRUM', 'KANBAN'));

-- Positive issue numbers, nonnegative counters/points, approved issue types.
ALTER TABLE "project_issue_counters"
    ADD CONSTRAINT "chk_project_issue_counters_last_number"
        CHECK ("last_number" >= 0);

ALTER TABLE "issues"
    ADD CONSTRAINT "chk_issues_issue_number" CHECK ("issue_number" > 0),
    ADD CONSTRAINT "chk_issues_story_points" CHECK ("story_points" >= 0),
    ADD CONSTRAINT "chk_issues_type"
        CHECK ("type" IN ('EPIC', 'STORY', 'TASK', 'BUG')),
    ADD CONSTRAINT "chk_issues_status"
        CHECK ("status" IN ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'CHANGES_REQUESTED', 'DONE')),
    ADD CONSTRAINT "chk_issues_no_self_parent" CHECK ("parent_epic_id" <> "id"),
    ADD CONSTRAINT "chk_issues_story_parent" CHECK ("parent_epic_id" IS NULL OR "type" = 'STORY');

-- D01: unique directed edges already exist above. Unordered RELATES_TO
-- pairs also need uniqueness, regardless of which endpoint is first.
ALTER TABLE "issue_dependencies"
    ADD CONSTRAINT "chk_issue_dependencies_no_self"
        CHECK ("source_issue_id" <> "target_issue_id"),
    ADD CONSTRAINT "chk_issue_dependencies_type"
        CHECK ("type" IN ('BLOCKS', 'RELATES_TO'));

CREATE UNIQUE INDEX "uq_issue_dependencies_relates_pair"
    ON "issue_dependencies" (
        LEAST("source_issue_id", "target_issue_id"),
        GREATEST("source_issue_id", "target_issue_id")
    ) WHERE "type" = 'RELATES_TO';

-- D10: sprint state and current-allocation invariants. Retain historical rows.
ALTER TABLE "sprints"
    ADD CONSTRAINT "chk_sprints_status"
        CHECK ("status" IN ('PLANNED', 'ACTIVE', 'COMPLETED'));

CREATE UNIQUE INDEX "uq_sprints_one_active_per_project"
    ON "sprints" ("project_id") WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "uq_sprint_issues_active_membership"
    ON "sprint_issues" ("sprint_id", "issue_id") WHERE "removed_at" IS NULL;

CREATE UNIQUE INDEX "uq_sprint_issues_current_issue"
    ON "sprint_issues" ("issue_id") WHERE "removed_at" IS NULL;

-- D05: nonnegative historical points; existing FK RESTRICT protects parents.
ALTER TABLE "sprint_completion_snapshots"
    ADD CONSTRAINT "chk_sprint_completion_snapshots_committed"
        CHECK ("committed_points" >= 0),
    ADD CONSTRAINT "chk_sprint_completion_snapshots_completed"
        CHECK ("completed_points" >= 0),
    ADD CONSTRAINT "chk_sprint_completion_snapshots_remaining"
        CHECK ("remaining_points" >= 0);

ALTER TABLE "sprint_issue_snapshots"
    ADD CONSTRAINT "chk_sprint_issue_snapshots_points" CHECK ("points" >= 0);

-- Preserve immutable snapshot rows. INSERT remains allowed for atomic sprint
-- completion. Privileged recovery requires a separate, explicitly reviewed
-- operation; ordinary UPDATE, DELETE and TRUNCATE are rejected.
CREATE FUNCTION "reject_sprint_snapshot_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Sprint snapshot history is immutable (% on %)', TG_OP, TG_TABLE_NAME
        USING ERRCODE = '23514';
    RETURN NULL;
END;
$$;

CREATE TRIGGER "trg_sprint_completion_snapshots_immutable"
    BEFORE UPDATE OR DELETE OR TRUNCATE ON "sprint_completion_snapshots"
    FOR EACH STATEMENT EXECUTE FUNCTION "reject_sprint_snapshot_mutation"();

CREATE TRIGGER "trg_sprint_issue_snapshots_immutable"
    BEFORE UPDATE OR DELETE OR TRUNCATE ON "sprint_issue_snapshots"
    FOR EACH STATEMENT EXECUTE FUNCTION "reject_sprint_snapshot_mutation"();

-- D02: one unresolved review, no self-review and mandatory rejection notes.
-- reviewer_id remains nullable so its documented ON DELETE SET NULL works.
ALTER TABLE "issue_reviews"
    ADD CONSTRAINT "chk_issue_reviews_status"
        CHECK ("status" IN ('SUBMITTED', 'APPROVED', 'CHANGES_REQUESTED')),
    ADD CONSTRAINT "chk_issue_reviews_no_self_review"
        CHECK ("reviewer_id" IS NULL OR "reviewer_id" <> "submitter_id"),
    ADD CONSTRAINT "chk_issue_reviews_rejection_note"
        CHECK ("status" <> 'CHANGES_REQUESTED' OR
               ("notes" IS NOT NULL AND "notes" ~ '[^[:space:]]'));

CREATE UNIQUE INDEX "uq_issue_reviews_unresolved"
    ON "issue_reviews" ("issue_id") WHERE "status" = 'SUBMITTED';

-- M13/M14: documented file-size protection and unread notification lookup.
ALTER TABLE "project_documents"
    ADD CONSTRAINT "chk_project_documents_size_bytes" CHECK ("size_bytes" >= 0);

CREATE INDEX "idx_notifications_unread_recipient"
    ON "notifications" ("recipient_id", "created_at" DESC)
    WHERE "read_at" IS NULL;

-- Other role/status/priority sets remain TEXT and follow the approved backend
-- contract. No invented lifecycle values, account seeds or credential grants.
-- Separate runtime privilege setup must deny audit/snapshot mutations and DDL.
-- Same-project references, hierarchy, eligible users, cycles, immutable issue
-- identity/project keys, review decisions and sprint transitions are enforced
-- by concurrency-safe backend transactions; test these during feature work.

COMMIT;
