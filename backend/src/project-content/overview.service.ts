import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type { PaginationDto } from '../common/dto/pagination.dto';
import { contentPagination } from './content-pagination';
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

    return this.prisma.$transaction(
      async (tx) => {
        const project = await tx.project.findFirst({
          where: { AND: [{ id: projectId }, visibility] },
          include: { owningTeam: { select: { id: true, name: true } } },
        });
        // A student may see the project percentage and current sprint, never
        // the supervisor feed. Recheck membership in this same snapshot.
        const memberProject = project ? null : await tx.project.findFirst({
          where: { id: projectId, owningTeam: { memberships: { some: { userId } } } },
          select: { id: true, archivedAt: true },
        });
        if (!project && !memberProject) throw new NotFoundException('Project not found');
        const tasks = { projectId, type: 'TASK', archivedAt: null };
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
        if (!project) {
          return {
            project: memberProject,
            percentComplete: progress.percentComplete,
            currentSprint,
            recentWorkUpdates: [],
          };
        }
        const storyCount = await tx.issue.count({
          where: { projectId, type: 'STORY', archivedAt: null },
        });
        const recentWorkUpdates = await this.readUpdates(tx, projectId, 6, 0);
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

  async listUpdates(userId: string, projectId: string, query: PaginationDto) {
    const { page, limit, skip } = contentPagination(query);
    const visibility = await this.scope.supervisorProjectReadFilter(userId);
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { AND: [{ id: projectId }, visibility] },
        select: { id: true },
      });
      if (!project) throw new NotFoundException('Project not found');
      const items = await this.readUpdates(tx, projectId, limit, skip);
      const [count] = await tx.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*)::int AS total ${this.updateSources(projectId)}
      `;
      return { items, total: count.total, page, limit };
    }, { isolationLevel: 'RepeatableRead' });
  }

  // Include changes to a reused team only during this project's assignment.
  // TEAM_CREATED is the team's origin, independent of its project assignments.
  private updateSources(projectId: string) {
    return Prisma.sql`
      FROM projects p
      JOIN audit_logs a ON a.target_type IN
        ('PROJECT', 'ISSUE', 'STORY', 'TASK', 'SPRINT', 'PROJECT_DOCUMENT', 'DOCUMENT', 'TEAM')
      LEFT JOIN issues i ON a.target_type IN ('ISSUE', 'STORY', 'TASK')
        AND a.target_id = i.id::text AND i.project_id = p.id
      LEFT JOIN sprints s ON a.target_type = 'SPRINT'
        AND a.target_id = s.id::text AND s.project_id = p.id
      LEFT JOIN project_documents d ON a.target_type IN ('PROJECT_DOCUMENT', 'DOCUMENT')
        AND a.target_id = d.id::text AND d.project_id = p.id
      LEFT JOIN teams t ON a.target_type = 'TEAM'
        AND t.id = p.owning_team_id AND a.target_id = t.id::text
      WHERE p.id = ${projectId}::uuid AND (
        (a.target_type = 'PROJECT' AND a.target_id = p.id::text)
        OR i.id IS NOT NULL OR s.id IS NOT NULL OR d.id IS NOT NULL
        OR (t.id IS NOT NULL AND (
          a.action = 'TEAM_CREATED' OR (
            a.action IN ('TEAM_MEMBERS_ADDED', 'TEAM_MEMBER_REMOVED', 'TEAM_LEADER_APPOINTED')
            AND (p.archived_at IS NULL OR a.created_at <= p.archived_at)
            AND EXISTS (
              SELECT 1 FROM audit_logs assignment
              WHERE assignment.target_type = 'PROJECT' AND assignment.target_id = p.id::text
                AND assignment.action = 'PROJECT_TEAM_ASSIGNED'
                AND assignment.metadata->>'teamId' = t.id::text
                AND assignment.created_at <= a.created_at
            )
          )
        ))
      )
    `;
  }

  private readUpdates(tx: Prisma.TransactionClient, projectId: string, limit: number, skip: number) {
    // Only expose display fields. Never forward raw audit metadata to the client.
    return tx.$queryRaw<WorkUpdate[]>`
      SELECT events.*, u.name AS "actorName" FROM (
        SELECT a.id, a.actor_id AS "actorId", a.action,
               CASE WHEN a.target_type = 'ISSUE' THEN i.type ELSE a.target_type END AS "targetType",
               a.target_id AS "targetId",
               COALESCE(i.title, s.name, d.filename, t.name, p.title) AS "targetTitle",
               a.created_at AS "createdAt"
        ${this.updateSources(projectId)}
        ORDER BY a.created_at DESC, a.id DESC LIMIT ${limit} OFFSET ${skip}
      ) events
      LEFT JOIN users u ON u.id = events."actorId"
      ORDER BY events."createdAt" DESC, events.id DESC
    `;
  }
}
