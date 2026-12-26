import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { taskProgress } from './overview.service';
import type {
  AddSprintTasksDto,
  CreateSprintDto,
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

  // Progress of the active tasks currently in a sprint, using the
  // same calculation as the project overview.
  private async progress(sprintId: string) {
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
        progress: await this.progress(sprint.id),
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
      progress: await this.progress(sprintId),
      tasks: memberships.map((m) => ({ ...m.issue, addedAt: m.addedAt })),
    };
  }

  async createSprint(actorId: string, projectId: string, dto: CreateSprintDto) {
    const plannedStartDate = toDate(dto.plannedStartDate) ?? null;
    const plannedEndDate = toDate(dto.plannedEndDate) ?? null;
    assertDateOrder(plannedStartDate, plannedEndDate);

    const sprintId = await this.prisma.$transaction(async (tx) => {
      const project = await tx.project.findUnique({
        where: { id: projectId },
        select: { type: true, archivedAt: true },
      });
      if (!project) throw new NotFoundException('Project not found');
      if (project.archivedAt) {
        throw new ConflictException('Archived projects cannot receive sprints');
      }
      if (project.type !== 'SCRUM') {
        throw new ConflictException(
          'Sprints are only available for Scrum projects',
        );
      }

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

  async addTasks(
    actorId: string,
    projectId: string,
    sprintId: string,
    dto: AddSprintTasksDto,
  ) {
    try {
      await this.prisma.$transaction(async (tx) => {
        // Lock the sprint row so allocations to it run one at a time.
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
          select: { id: true },
        });
        if (tasks.length !== dto.taskIds.length) {
          throw new BadRequestException(
            'Every task must be an active task of this project',
          );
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
          data: toAdd.map((issueId) => ({ sprintId, issueId })),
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

  async removeTask(
    actorId: string,
    projectId: string,
    sprintId: string,
    taskId: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const sprint = await tx.sprint.findFirst({
        where: { id: sprintId, projectId },
        select: { status: true },
      });
      if (!sprint) throw new NotFoundException('Sprint not found');
      if (sprint.status === 'COMPLETED') {
        throw new ConflictException('Completed sprints cannot be changed');
      }

      // Close the membership instead of deleting it, to keep history.
      const { count } = await tx.sprintIssue.updateMany({
        where: { sprintId, issueId: taskId, removedAt: null },
        data: { removedAt: new Date() },
      });
      if (count === 0) throw new NotFoundException('Task is not in this sprint');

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
        // Lock the project so two sprints cannot be started at once.
        const [project] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM projects WHERE id = ${projectId}::uuid FOR UPDATE
        `;
        if (!project) throw new NotFoundException('Project not found');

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
          // Rule: every task of the current sprint must be DONE first.
          const unfinished = await tx.issue.count({
            where: {
              type: 'TASK',
              archivedAt: null,
              status: { not: 'DONE' },
              sprintIssues: { some: { sprintId: active.id, removedAt: null } },
            },
          });
          if (unfinished > 0) {
            throw new ConflictException(
              `Complete all tasks in the current sprint before starting a new one (${unfinished} remaining)`,
            );
          }

          await tx.sprint.update({
            where: { id: active.id },
            data: { status: 'COMPLETED', completedAt: new Date() },
            select: { id: true },
          });

          await tx.auditLog.create({
            data: {
              actorId,
              action: 'SPRINT_COMPLETED',
              targetType: 'SPRINT',
              targetId: active.id,
              metadata: { projectId },
            },
          });
        }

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
            metadata: { projectId },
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
}