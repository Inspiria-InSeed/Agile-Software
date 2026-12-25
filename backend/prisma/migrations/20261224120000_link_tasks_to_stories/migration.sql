-- Optional relationship; existing stories and tasks are not modified.
ALTER TABLE "issues" ADD COLUMN "parent_story_id" UUID;
ALTER TABLE "issues" ADD CONSTRAINT "issues_parent_story_id_fkey"
FOREIGN KEY ("parent_story_id") REFERENCES "issues"("id")
ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "issues" ADD CONSTRAINT "chk_issues_parent_story"
CHECK ("parent_story_id" IS NULL OR ("type" = 'TASK' AND "parent_story_id" <> "id"));
CREATE INDEX "idx_issues_parent_story_id" ON "issues"("parent_story_id");
