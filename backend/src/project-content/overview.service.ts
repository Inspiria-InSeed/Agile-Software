import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TeamScopeService } from '../auth/team-scope.service';

export function taskProgress(groups: { status: string; _count: { _all: number } }[]) {
  const count = (status: string) =>
    groups.find((group) => group.status === status)?._count._all ?? 0;
  const todo = count('TODO');
  const inProgress = count('IN_PROGRESS');
  const inReview = count('IN_REVIEW');
  const changesRequested = count('CHANGES_REQUESTED');
  const done = count('DONE');
  const total = groups.reduce((sum, group) => sum + group._count._all, 0);
  return {
    total,
    todo,
    inProgress,
    inReview,
    changesRequested,
    done,
    percentComplete: total ? Math.round((done * 100) / total) : 0,
  };
}

export interface WorkUpdate {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  targetType: string;
  targetId: string;
  targetTitle: string | null;
  createdAt: Date;
}

@Injectable()
export class OverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeamScopeService,
  ) {}

  async getOverview(userId: string, projectId: string) {
    const visibility = await this.scope.supervisorProjectReadFilter(userId);
    // Supervisors only (the controller guard enforces the role).
    return this.prisma.$transaction(
      async (tx) => {
        const project = await tx.project.findFirst({
          where: { AND: [{ id: projectId }, visibility] },
          include: { owningTeam: { select: { id: true, name: true } } },
        });
        if (!project) throw new NotFoundException('Project not found');
        const tasks = { projectId, type: 'TASK', archivedAt: null };
        const storyCount = await tx.issue.count({
          where: { projectId, type: 'STORY', archivedAt: null },
        });
        const taskGroups = await tx.issue.groupBy({
          by: ['status'],
          where: tasks,
          _count: { _all: true },
        });
        const progress = taskProgress(taskGroups);
        const sprint = await tx.sprint.findFirst({
          where: { projectId, status: 'ACTIVE' },
          select: {
            id: true,
            name: true,
            goal: true,
            status: true,
            plannedStartDate: true,
            plannedEndDate: true,
            startedAt: true,
          },
        });
        const sprintGroups = sprint
          ? await tx.issue.groupBy({
              by: ['status'],
              where: {
                ...tasks,
                sprintIssues: {
                  some: { sprintId: sprint.id, removedAt: null },
                },
              },
              _count: { _all: true },
            })
          : [];
        const currentSprint = sprint
          ? { ...sprint, progress: taskProgress(sprintGroups) }
          : null;
        // Only records verified to belong to this project enter the timeline.
        // Do not expose audit metadata, account credentials or unrelated records.
        const recentWorkUpdates = await tx.$queryRaw<WorkUpdate[]>`
        SELECT a.id, a.actor_id AS "actorId", u.name AS "actorName", a.action,
               a.target_type AS "targetType", a.target_id AS "targetId",
               COALESCE(i.title, s.name, d.filename, p.title) AS "targetTitle",
               a.created_at AS "createdAt"
        FROM audit_logs a
        LEFT JOIN users u ON u.id = a.actor_id
        LEFT JOIN projects p ON a.target_type = 'PROJECT' AND a.target_id = p.id::text
          AND p.id = ${projectId}::uuid
        LEFT JOIN issues i ON a.target_type IN ('ISSUE', 'STORY', 'TASK') AND a.target_id = i.id::text
          AND i.project_id = ${projectId}::uuid
        LEFT JOIN sprints s ON a.target_type = 'SPRINT' AND a.target_id = s.id::text
          AND s.project_id = ${projectId}::uuid
        LEFT JOIN project_documents d ON a.target_type IN ('PROJECT_DOCUMENT', 'DOCUMENT') AND a.target_id = d.id::text
          AND d.project_id = ${projectId}::uuid
        WHERE p.id IS NOT NULL OR i.id IS NOT NULL OR s.id IS NOT NULL OR d.id IS NOT NULL
        ORDER BY a.created_at DESC, a.id DESC LIMIT 10
      `;
        const status = project.archivedAt
          ? 'ARCHIVED'
          : progress.total > 0 && progress.done === progress.total
            ? 'DONE'
            : progress.total > progress.todo || sprint
              ? 'IN_PROGRESS'
              : 'NOT_STARTED';
        return {
          project: { ...project, status },
          storyCount,
          taskCount: progress.total,
          percentComplete: progress.percentComplete,
          taskProgress: progress,
          currentSprint,
          recentWorkUpdates,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
