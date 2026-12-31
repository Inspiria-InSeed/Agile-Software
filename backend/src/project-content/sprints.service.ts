import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { taskProgress } from './overview.service';
import type {
  AddSprintTasksDto,
  CreateSprintDto,
  CompleteSprintDto,
  UpdateSprintDto,
} from './dto/sprint.dto';

const TX_OPTIONS = {
  isolationLevel: 'ReadCommitted',
  maxWait: 10000,
  timeout: 10000,
} as const;

const sprintSelect = {
  id: true,
  projectId: true,
  name: true,
  goal: true,
  status: true,
  plannedStartDate: true,
  plannedEndDate: true,
  startedAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

// "2026-12-28" -> a Date at midnight UTC; undefined stays undefined.
function toDate(value?: string): Date | undefined {
  return value === undefined ? undefined : new Date(`${value}T00:00:00.000Z`);
}

function assertDateOrder(start?: Date | null, end?: Date | null) {
  if (start && end && end < start) {
    throw new BadRequestException(
      'plannedEndDate must not be before plannedStartDate',
    );
  }
}

// Prisma reports a unique-index violation with code P2002.
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

@Injectable()
export class SprintsService {
  constructor(private readonly prisma: PrismaService) {}

  // Serialize allocation, editing, starting and completing in the same order.
  // The guard runs before the transaction, so recheck the current appointment.
  private async lockProject(tx: Prisma.TransactionClient, projectId: string, actorId: string) {
    const [project] = await tx.$queryRaw<{ type: string; archivedAt: Date | null }[]>`
      SELECT p.type, p.archived_at AS "archivedAt"
      FROM projects p
      JOIN teams t ON t.id = p.owning_team_id
      JOIN team_memberships m ON m.team_id = t.id AND m.user_id = t.leader_id
      JOIN users u ON u.id = m.user_id
      WHERE p.id = ${projectId}::uuid AND t.leader_id = ${actorId}::uuid
        AND u.status = 'ACTIVE' AND u.global_role = 'STUDENT'
      FOR UPDATE OF p FOR SHARE OF t, m, u
    `;
    if (!project) throw new ForbiddenException('Only the current project team leader can manage sprints');
    if (project.archivedAt) throw new ConflictException('Archived projects cannot be changed');
    if (project.type !== 'SCRUM') {
      throw new ConflictException('Sprints are only available for Scrum projects');
    }
  }

  private async progress(sprintId: string, status: string) {
    // Older completed sprints may predate completion snapshots.
    if (status === 'COMPLETED') {
      const snapshot = await this.prisma.sprintCompletionSnapshot.findUnique({
        where: { sprintId },
        select: { issueSnapshots: { select: { finalStatus: true } } },
      });
      if (snapshot) {
        const counts = new Map<string, number>();
        for (const { finalStatus } of snapshot.issueSnapshots) {
          counts.set(finalStatus, (counts.get(finalStatus) ?? 0) + 1);
        }
        return taskProgress(Array.from(counts, ([state, total]) => ({
          status: state, _count: { _all: total },
        })));
      }
    }
    const groups = await this.prisma.issue.groupBy({
      by: ['status'],
      where: {
        type: 'TASK',
        archivedAt: null,
        sprintIssues: { some: { sprintId, removedAt: null } },
      },
      _count: { _all: true },
    });
    return taskProgress(groups);
  }

  async listSprints(projectId: string) {
    const sprints = await this.prisma.sprint.findMany({
      where: { projectId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: sprintSelect,
    });
    return Promise.all(
      sprints.map(async (sprint) => ({
        ...sprint,
        progress: await this.progress(sprint.id, sprint.status),
      })),
    );
  }

  async getSprint(projectId: string, sprintId: string) {
    // The project in the URL must own the sprint.
    const sprint = await this.prisma.sprint.findFirst({
      where: { id: sprintId, projectId },
      select: sprintSelect,
    });
    if (!sprint) throw new NotFoundException('Sprint not found');

    if (sprint.status === 'COMPLETED') {
      const history = await this.completedDetails(projectId, sprintId);
      if (history) return { ...sprint, ...history };
    }

    const memberships = await this.prisma.sprintIssue.findMany({
      where: {
        sprintId,
        removedAt: null,
        issue: { type: 'TASK', archivedAt: null },
      },
      orderBy: { addedAt: 'asc' },
      select: {
        addedAt: true,
        issue: {
          select: {
            id: true,
            issueNumber: true,
            title: true,
            status: true,
            priority: true,
            storyPoints: true,
            assigneeId: true,
          },
        },
      },
    });

    return {
      ...sprint,
      progress: await this.progress(sprintId, sprint.status),
      tasks: memberships.map((m) => ({ ...m.issue, addedAt: m.addedAt })),
    };
  }

  private async completedDetails(projectId: string, sprintId: string) {
    const snapshot = await this.prisma.sprintCompletionSnapshot.findUnique({
      where: { sprintId },
      select: {
        committedPoints: true, completedPoints: true, remainingPoints: true,
        issueSnapshots: {
          where: { issue: { projectId } },
          orderBy: { issue: { issueNumber: 'asc' } },
          select: {
            finalStatus: true, points: true, committed: true,
            issue: { select: {
              id: true, issueNumber: true, title: true, priority: true, assigneeId: true,
              sprintIssues: { where: { sprintId }, orderBy: { addedAt: 'desc' }, take: 1, select: { addedAt: true } },
            } },
          },
        },
      },
    });
    if (!snapshot) return null;
    const { issueSnapshots, ...points } = snapshot;
    // Older snapshots only stored final status and points. Use the linked issue
    // for fields that were not recorded at the time of completion.
    const event = await this.prisma.auditLog.findFirst({
      where: { targetType: 'SPRINT', targetId: sprintId, action: 'SPRINT_COMPLETED' },
      select: { metadata: true },
    });
    const recorded = (event?.metadata as Prisma.JsonObject | undefined)?.taskDetails as
      Record<string, { priority: string; assigneeId: string | null; title: string }> | undefined;
    const counts = new Map<string, number>();
    const tasks = issueSnapshots.map(({ issue, finalStatus, points: storyPoints, committed }) => {
      counts.set(finalStatus, (counts.get(finalStatus) ?? 0) + 1);
      const { sprintIssues, ...fields } = issue;
      const saved = recorded?.[issue.id];
      return {
        ...fields, title: saved?.title ?? fields.title, priority: saved?.priority ?? fields.priority,
        assigneeId: saved ? saved.assigneeId : fields.assigneeId,
        status: finalStatus, storyPoints, committed, addedAt: sprintIssues[0]?.addedAt ?? null,
      };
    });
    const progress = taskProgress(Array.from(counts, ([status, total]) => ({ status, _count: { _all: total } })));
    return { ...points, progress, tasks };
  }

  async createSprint(actorId: string, projectId: string, dto: CreateSprintDto) {
    const plannedStartDate = toDate(dto.plannedStartDate) ?? null;
    const plannedEndDate = toDate(dto.plannedEndDate) ?? null;
    assertDateOrder(plannedStartDate, plannedEndDate);

    const sprintId = await this.prisma.$transaction(async (tx) => {
      await this.lockProject(tx, projectId, actorId);
      const sprint = await tx.sprint.create({
        data: {
          projectId,
          name: dto.name,
          goal: dto.goal || null,
          plannedStartDate,
          plannedEndDate,
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'SPRINT_CREATED',
          targetType: 'SPRINT',
          targetId: sprint.id,
          metadata: { projectId },
        },
      });

      return sprint.id;
    }, TX_OPTIONS);

    return this.getSprint(projectId, sprintId);
  }

  async updateSprint(
    actorId: string,
    projectId: string,
    sprintId: string,
    dto: UpdateSprintDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockProject(tx, projectId, actorId);
      const current = await tx.sprint.findFirst({
        where: { id: sprintId, projectId },
        select: { status: true, plannedStartDate: true, plannedEndDate: true },
      });
      if (!current) throw new NotFoundException('Sprint not found');
      if (current.status === 'COMPLETED') {
        throw new ConflictException('Completed sprints cannot be changed');
      }

      const plannedStartDate = toDate(dto.plannedStartDate);
      const plannedEndDate = toDate(dto.plannedEndDate);
      assertDateOrder(
        plannedStartDate ?? current.plannedStartDate,
        plannedEndDate ?? current.plannedEndDate,
      );

      // Only touch the selected tasks. The project lock serializes this check with moves and status updates.
      await this.editTasks(tx, actorId, projectId, sprintId, current.status, dto);

      // Fields left undefined are not changed by Prisma.
      await tx.sprint.update({
        where: { id: sprintId },
        data: { name: dto.name, goal: dto.goal, plannedStartDate, plannedEndDate },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'SPRINT_UPDATED',
          targetType: 'SPRINT',
          targetId: sprintId,
          metadata: { projectId },
        },
      });
    }, TX_OPTIONS);

    return this.getSprint(projectId, sprintId);
  }

  private async editTasks(
    tx: Prisma.TransactionClient,
    actorId: string,
    projectId: string,
    sprintId: string,
    status: string,
    { addTaskIds = [], removeTaskIds = [] }: UpdateSprintDto,
  ) {
    const add = addTaskIds.map((id) => id.toLowerCase());
    const remove = removeTaskIds.map((id) => id.toLowerCase());
    const ids = [...add, ...remove];
    if (!ids.length) return;
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Choose each task only once.');
    }

    const tasks = await tx.issue.findMany({
      where: { id: { in: ids }, projectId, type: 'TASK', archivedAt: null },
      select: {
        id: true, status: true,
        sprintIssues: { where: { removedAt: null }, select: { sprintId: true } },
      },
    });
    const adding = new Set(add);
    const stale = tasks.length !== ids.length || tasks.some((task) => {
      if (task.status === 'DONE') return true;
      if (adding.has(task.id)) return task.sprintIssues.length !== 0;
      return task.sprintIssues[0]?.sprintId !== sprintId.toLowerCase();
    });
    if (stale) {
      throw new ConflictException('A selected task changed or is no longer eligible. Refresh the board and try again.');
    }

    if (remove.length) {
      const result = await tx.sprintIssue.updateMany({
        where: { sprintId, issueId: { in: remove }, removedAt: null },
        data: { removedAt: new Date() },
      });
      if (result.count !== remove.length) throw new ConflictException('Sprint tasks changed. Refresh and try again.');
      await tx.auditLog.createMany({
        data: remove.map((taskId) => ({
          actorId, action: 'SPRINT_TASK_REMOVED', targetType: 'SPRINT', targetId: sprintId,
          metadata: { projectId, taskId },
        })),
      });
    }
    if (add.length) {
      await tx.sprintIssue.createMany({
        data: add.map((issueId) => ({ sprintId, issueId, committed: status === 'PLANNED' })),
      });
      await tx.auditLog.create({
        data: {
          actorId, action: 'SPRINT_TASKS_ADDED', targetType: 'SPRINT', targetId: sprintId,
          metadata: { projectId, taskIds: add },
        },
      });
    }
  }

  async addTasks(
    actorId: string,
    projectId: string,
    sprintId: string,
    dto: AddSprintTasksDto,
  ) {
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lockProject(tx, projectId, actorId);
        const [sprint] = await tx.$queryRaw<{ status: string }[]>`
          SELECT status FROM sprints
          WHERE id = ${sprintId}::uuid AND project_id = ${projectId}::uuid
          FOR UPDATE
        `;
        if (!sprint) throw new NotFoundException('Sprint not found');
        if (sprint.status === 'COMPLETED') {
          throw new ConflictException('Completed sprints cannot receive tasks');
        }

        const tasks = await tx.issue.findMany({
          where: {
            id: { in: dto.taskIds },
            projectId,
            type: 'TASK',
            archivedAt: null,
          },
          select: { id: true, status: true },
        });
        if (tasks.length !== dto.taskIds.length) {
          throw new BadRequestException(
            'Every task must be an active task of this project',
          );
        }

        // lockProject holds the project row exclusively while task writers take a shared lock.
        if (tasks.some((task) => task.status === 'DONE')) {
          throw new ConflictException('Completed tasks cannot be moved.');
        }

        // A task can be in only one sprint at a time.
        const current = await tx.sprintIssue.findMany({
          where: { issueId: { in: dto.taskIds }, removedAt: null },
          select: { issueId: true, sprintId: true },
        });
        if (current.some((m) => m.sprintId !== sprintId)) {
          throw new ConflictException('A task is already in another sprint');
        }

        const alreadyHere = new Set(current.map((m) => m.issueId));
        const toAdd = dto.taskIds.filter((id) => !alreadyHere.has(id));
        if (toAdd.length === 0) return;

        await tx.sprintIssue.createMany({
          data: toAdd.map((issueId) => ({ sprintId, issueId, committed: sprint.status === 'PLANNED' })),
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'SPRINT_TASKS_ADDED',
            targetType: 'SPRINT',
            targetId: sprintId,
            metadata: { projectId, taskIds: toAdd },
          },
        });
      }, TX_OPTIONS);
    } catch (error) {
      // The database's own one-sprint-per-task rule caught a race.
      if (isUniqueViolation(error)) {
        throw new ConflictException('A task is already in another sprint');
      }
      throw error;
    }

    return this.getSprint(projectId, sprintId);
  }

  async removeTask(actorId: string, projectId: string, sprintId: string, taskId: string) {
    return this.moveTask(actorId, projectId, sprintId, taskId, null);
  }

  async moveTask(
    actorId: string,
    projectId: string,
    sprintId: string,
    taskId: string,
    destination: string | null,
  ) {
    const targetSprintId = destination?.toLowerCase() ?? null;
    if (targetSprintId === sprintId.toLowerCase()) {
      throw new BadRequestException('Choose a different sprint');
    }
    await this.prisma.$transaction(async (tx) => {
      await this.lockProject(tx, projectId, actorId);
      const sprint = await tx.sprint.findFirst({
        where: { id: sprintId, projectId },
        select: { status: true },
      });
      if (!sprint) throw new NotFoundException('Sprint not found');
      if (sprint.status === 'COMPLETED') {
        throw new ConflictException('Completed sprints cannot be changed');
      }

      const task = await tx.issue.findFirst({
        where: { id: taskId, projectId, type: 'TASK', archivedAt: null },
        select: { status: true },
      });
      if (!task) throw new NotFoundException('Task not found');
      if (task.status === 'DONE') throw new ConflictException('Completed tasks cannot be moved.');

      const target = targetSprintId ? await tx.sprint.findFirst({
        where: { id: targetSprintId, projectId, status: { in: ['PLANNED', 'ACTIVE'] } },
        select: { id: true, status: true },
      }) : null;
      if (targetSprintId && !target) {
        throw new ConflictException('Choose an open sprint in this project.');
      }

      // Close the membership instead of deleting it, to keep history.
      const { count } = await tx.sprintIssue.updateMany({
        where: { sprintId, issueId: taskId, removedAt: null },
        data: { removedAt: new Date() },
      });
      if (count === 0) throw new NotFoundException('Task is not in this sprint');
      if (target) {
        await tx.sprintIssue.create({
          data: { sprintId: target.id, issueId: taskId, committed: target.status === 'PLANNED' },
        });
        await tx.auditLog.create({
          data: {
            actorId, action: 'SPRINT_TASKS_ADDED', targetType: 'SPRINT', targetId: target.id,
            metadata: { projectId, fromSprintId: sprintId, taskIds: [taskId] },
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'SPRINT_TASK_REMOVED',
          targetType: 'SPRINT',
          targetId: sprintId,
          metadata: { projectId, taskId },
        },
      });
    }, TX_OPTIONS);

    return this.getSprint(projectId, sprintId);
  }

  async startSprint(actorId: string, projectId: string, sprintId: string) {
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lockProject(tx, projectId, actorId);
        const sprint = await tx.sprint.findFirst({
          where: { id: sprintId, projectId },
          select: { status: true },
        });
        if (!sprint) throw new NotFoundException('Sprint not found');
        if (sprint.status !== 'PLANNED') {
          throw new ConflictException('Only planned sprints can be started');
        }

        const active = await tx.sprint.findFirst({
          where: { projectId, status: 'ACTIVE' },
          select: { id: true },
        });

        if (active) {
          // Starting another sprint never implicitly moves unfinished work.
          await this.finishActive(tx, actorId, projectId, active.id, {});
        }

        // Capture the original scope before later additions, removals or returns.
        const initial = await tx.sprintIssue.findMany({
          where: { sprintId, removedAt: null, issue: { projectId, type: 'TASK', archivedAt: null } },
          select: { issueId: true, issue: { select: { storyPoints: true } } },
        });
        const commitment = initial.map(({ issueId, issue }) => ({ issueId, points: issue.storyPoints ?? 0 }));

        await tx.sprint.update({
          where: { id: sprintId },
          data: { status: 'ACTIVE', startedAt: new Date() },
          select: { id: true },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'SPRINT_STARTED',
            targetType: 'SPRINT',
            targetId: sprintId,
            metadata: { projectId, commitment },
          },
        });
      }, TX_OPTIONS);
    } catch (error) {
      // The database's own one-active-sprint rule caught a race.
      if (isUniqueViolation(error)) {
        throw new ConflictException('Another sprint is already active');
      }
      throw error;
    }

    return this.getSprint(projectId, sprintId);
  }

  async completeSprint(
    actorId: string,
    projectId: string,
    sprintId: string,
    dto: CompleteSprintDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockProject(tx, projectId, actorId);
      const sprint = await tx.sprint.findFirst({
        where: { id: sprintId, projectId },
        select: { status: true },
      });
      if (!sprint) throw new NotFoundException('Sprint not found');
      if (sprint.status !== 'ACTIVE') {
        throw new ConflictException('Only active sprints can be completed');
      }
      await this.finishActive(tx, actorId, projectId, sprintId, dto);
    }, TX_OPTIONS);
    return this.getSprint(projectId, sprintId);
  }

  private async initialCommitment(tx: Prisma.TransactionClient, projectId: string, sprintId: string) {
    const start = await tx.auditLog.findFirst({
      where: { targetType: 'SPRINT', targetId: sprintId, action: 'SPRINT_STARTED' },
      select: { metadata: true },
    });
    const rows = (start?.metadata as Prisma.JsonObject | undefined)?.commitment;
    if (Array.isArray(rows)) return rows as { issueId: string; points: number }[];

    // Sprints already active at deployment have no baseline event payload.
    // Reconstruct their original membership using the preserved time intervals.
    return tx.$queryRaw<{ issueId: string; points: number }[]>`
      SELECT DISTINCT si.issue_id AS "issueId", COALESCE(i.story_points, 0) AS points
      FROM sprint_issues si JOIN sprints s ON s.id = si.sprint_id
      JOIN issues i ON i.id = si.issue_id AND i.project_id = s.project_id
      WHERE s.id = ${sprintId}::uuid AND s.project_id = ${projectId}::uuid
        AND si.added_at <= s.started_at AND (si.removed_at IS NULL OR si.removed_at > s.started_at)
    `;
  }

  private async finishActive(
    tx: Prisma.TransactionClient,
    actorId: string,
    projectId: string,
    sprintId: string,
    { destination, targetSprintId }: CompleteSprintDto,
  ) {
    if ((destination === 'SPRINT') !== Boolean(targetSprintId)) {
      throw new BadRequestException('Provide targetSprintId only for a SPRINT destination');
    }
    if (targetSprintId) {
      const target = await tx.sprint.findFirst({
        where: { id: targetSprintId, projectId, status: 'PLANNED' },
        select: { id: true },
      });
      if (!target) throw new BadRequestException('Choose a planned sprint in this project');
    }

    // Capture the original workload before any memberships are closed.
    const tasks = await tx.$queryRaw<{
      id: string; status: string; points: number; title: string; priority: string; assigneeId: string | null;
    }[]>`
      SELECT i.id, i.status, COALESCE(i.story_points, 0) AS points,
             i.title, i.priority, i.assignee_id AS "assigneeId"
      FROM sprint_issues si JOIN issues i ON i.id = si.issue_id
      WHERE si.sprint_id = ${sprintId}::uuid AND si.removed_at IS NULL
        AND i.project_id = ${projectId}::uuid AND i.type = 'TASK' AND i.archived_at IS NULL
      ORDER BY i.id FOR UPDATE OF i, si
    `;
    const unfinished = tasks.filter((task) => task.status !== 'DONE');
    if (unfinished.length && !destination) {
      throw new ConflictException(
        `Complete the ${unfinished.length} remaining tasks or choose where to move them before closing the sprint`,
      );
    }

    const completedAt = new Date();
    const original = await this.initialCommitment(tx, projectId, sprintId);
    const committedIds = new Set(original.map((row) => row.issueId));
    const issues = tasks.map(({ id, status, points }) => ({
      issueId: id, finalStatus: status, points, committed: committedIds.has(id), completed: status === 'DONE',
    }));
    const taskDetails = Object.fromEntries(tasks.map(({ id, title, priority, assigneeId }) =>
      [id, { title, priority, assigneeId }],
    ));
    const sum = (rows: { points: number }[]) => rows.reduce((n, row) => n + row.points, 0);
    await tx.sprint.update({
      where: { id: sprintId },
      data: { status: 'COMPLETED', completedAt },
      select: { id: true },
    });
    await tx.sprintCompletionSnapshot.create({
      data: {
        sprintId,
        committedPoints: sum(original),
        completedPoints: sum(issues.filter((i) => i.completed)),
        remainingPoints: sum(unfinished),
        issueSnapshots: issues.length ? { createMany: { data: issues } } : undefined,
      },
      select: { id: true },
    });

    const taskIds = unfinished.map((task) => task.id);
    if (taskIds.length) {
      const removed = await tx.sprintIssue.updateMany({
        where: { sprintId, issueId: { in: taskIds }, removedAt: null },
        data: { removedAt: completedAt },
      });
      if (removed.count !== taskIds.length) throw new ConflictException('Sprint tasks changed');
      if (targetSprintId) {
        await tx.sprintIssue.createMany({
          data: taskIds.map((issueId) => ({ sprintId: targetSprintId, issueId })),
        });
        await tx.auditLog.create({
          data: {
            actorId, action: 'SPRINT_TASKS_ADDED', targetType: 'SPRINT',
            targetId: targetSprintId, metadata: { projectId, fromSprintId: sprintId, taskIds },
          },
        });
      }
    }
    await tx.auditLog.create({
      data: {
        actorId, action: 'SPRINT_COMPLETED', targetType: 'SPRINT', targetId: sprintId,
        metadata: { projectId, taskIds, taskDetails, destination: destination ?? null, targetSprintId: targetSprintId ?? null },
      },
    });
  }
}
