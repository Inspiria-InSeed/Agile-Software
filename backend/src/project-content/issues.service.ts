import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TeamScopeService } from '../auth/team-scope.service';
import type {
  AssignTaskDto,
  CreateStoryDto,
  CreateTaskDto,
  ListTasksDto,
  SearchContentDto,
  UpdateTaskPriorityDto,
  UpdateTaskStatusDto,
} from './dto/project-content.dto';
import { allocateIssueNumber, issueKey } from './issue-number';
import { contentPagination } from './content-pagination';

const storySelect = {
  id: true,
  projectId: true,
  issueNumber: true,
  title: true,
  description: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.IssueSelect;

const taskSelect = {
  ...storySelect,
  status: true,
  priority: true,
  storyPoints: true,
  assigneeId: true,
  dueDate: true,
  assignee: { select: { id: true, name: true } },
  parentStory: {
    select: {
      id: true,
      projectId: true,
      issueNumber: true,
      title: true,
      type: true,
      archivedAt: true,
    },
  },
  sprintIssues: {
    where: { removedAt: null },
    take: 1,
    select: {
      sprint: {
        select: { id: true, projectId: true, name: true, status: true },
      },
    },
  },
} as const satisfies Prisma.IssueSelect;

type StoryRecord = Prisma.IssueGetPayload<{ select: typeof storySelect }>;
type TaskRecord = Prisma.IssueGetPayload<{ select: typeof taskSelect }>;

function storyView<T extends StoryRecord>(record: T, projectKey: string) {
  const { issueNumber, ...story } = record;
  return { ...story, key: issueKey(projectKey, issueNumber) };
}

function taskView(record: TaskRecord, projectKey: string) {
  const { parentStory, sprintIssues, ...task } = record;
  const current = sprintIssues[0]?.sprint;
  // Do not expose unrelated project records, even if legacy data has bad links.
  return {
    ...storyView(task, projectKey),
    story:
      parentStory?.projectId === task.projectId &&
      parentStory.type === 'STORY' &&
      parentStory.archivedAt === null
        ? {
            id: parentStory.id,
            key: issueKey(projectKey, parentStory.issueNumber),
            title: parentStory.title,
          }
        : null,
    sprint:
      current?.projectId === task.projectId
        ? { id: current.id, name: current.name, status: current.status }
        : null,
  };
}

function searchFilter(
  search: string | undefined,
  projectKey: string,
): Prisma.IssueWhereInput {
  if (!search) return {};
  const prefix = `${projectKey.toUpperCase()}-`;
  const upper = search.toUpperCase();
  const suffix = upper.startsWith(prefix) ? upper.slice(prefix.length) : '';
  const number = /^\d+$/.test(suffix) ? Number(suffix) : 0;
  return {
    OR: [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
      ...(Number.isInteger(number) && number > 0 && number <= 2147483647
        ? [{ issueNumber: number }]
        : []),
    ],
  };
}

@Injectable()
export class IssuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeamScopeService,
  ) {}

  async createStory(actorId: string, projectId: string, dto: CreateStoryDto) {
    return this.prisma.$transaction(
      async (tx) => {
        const [project] = await tx.$queryRaw<
          { key: string; archivedAt: Date | null }[]
        >`
        SELECT key, archived_at AS "archivedAt" FROM projects
        WHERE id = ${projectId}::uuid FOR UPDATE
      `;
        if (!project) throw new NotFoundException('Project not found');
        if (project.archivedAt)
          throw new ConflictException(
            'Archived projects cannot receive stories',
          );

        const issueNumber = await allocateIssueNumber(tx, projectId);
        const story = await tx.issue.create({
          data: {
            projectId,
            issueNumber,
            type: 'STORY',
            title: dto.title,
            description: dto.description || null,
          },
          select: storySelect,
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'STORY_CREATED',
            targetType: 'ISSUE',
            targetId: story.id,
            metadata: { projectId, issueNumber },
          },
        });
        return storyView(story, project.key);
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
    );
  }

  // The guard resolves the task or story. Recheck the URL project, current
  // appointment and both memberships under the same locks as the write.
  private async checkTaskTeam(
    tx: Prisma.TransactionClient,
    actorId: string,
    projectId: string,
    access: 'LEADER' | 'MEMBER',
    assigneeId: string = actorId,
  ) {
    const [team] = await tx.$queryRaw<{ id: string; key: string }[]>`
      SELECT t.id, p.key
      FROM projects p
      JOIN teams t ON t.id = p.owning_team_id
      WHERE p.id = ${projectId}::uuid AND p.archived_at IS NULL
        AND (${access === 'MEMBER'}::boolean OR t.leader_id = ${actorId}::uuid)
      FOR SHARE OF p, t
    `;
    if (!team) throw new ForbiddenException('You cannot modify tasks for this project.');

    const members = await tx.$queryRaw<{ id: string }[]>`
      SELECT u.id
      FROM team_memberships m
      JOIN users u ON u.id = m.user_id
      WHERE m.team_id = ${team.id}::uuid
        AND u.id IN (${actorId}::uuid, ${assigneeId}::uuid)
        AND u.status = 'ACTIVE' AND u.global_role = 'STUDENT'
      ORDER BY u.id
      FOR SHARE OF m, u
    `;
    if (!members.some((m) => m.id === actorId.toLowerCase())) {
      throw new ForbiddenException('Your team membership has changed.');
    }
    if (!members.some((m) => m.id === assigneeId.toLowerCase())) {
      throw new BadRequestException('Choose an active member of this project team.');
    }
    return team.key;
  }

  // Read back the persisted row (including updatedAt) before releasing the write lock.
  private async savedTask(tx: Prisma.TransactionClient, taskId: string, key: string) {
    const task = await tx.issue.findUniqueOrThrow({
      where: { id: taskId },
      select: taskSelect,
    });
    return taskView(task, key);
  }

  private async logAssignment(
    tx: Prisma.TransactionClient,
    actorId: string,
    projectId: string,
    taskId: string,
    from: string | null,
    to: string,
  ) {
    await tx.auditLog.create({
      data: {
        actorId,
        action: from ? 'TASK_REASSIGNED' : 'TASK_ASSIGNED',
        targetType: 'TASK',
        targetId: taskId,
        metadata: { projectId, previousAssigneeId: from, assigneeId: to },
      },
    });
  }

  async assignTask(actorId: string, projectId: string, taskId: string, dto: AssignTaskDto) {
    const from = dto.expectedAssigneeId?.toLowerCase() ?? null;
    const to = dto.assigneeId.toLowerCase();
    if (from === to) throw new BadRequestException('Choose a different assignee.');

    return this.prisma.$transaction(async (tx) => {
      const key = await this.checkTaskTeam(tx, actorId, projectId, 'LEADER', to);
      if (dto.expectedStatus === 'DONE') throw new ConflictException('Completed tasks are read-only.');
      // A teammate may have claimed the task or started work since the dialog opened.
      const { count } = await tx.issue.updateMany({
        where: {
          id: taskId,
          projectId,
          type: 'TASK',
          archivedAt: null,
          assigneeId: from,
          status: dto.expectedStatus ?? { not: 'DONE' },
        },
        data: { assigneeId: to },
      });
      if (!count) {
        throw new ConflictException(
          'The task or its assignee changed. Refresh and check the task before retrying.',
        );
      }
      await this.logAssignment(tx, actorId, projectId, taskId, from, to);
      return this.savedTask(tx, taskId, key);
    });
  }

  async createTask(actorId: string, projectId: string, storyId: string, dto: CreateTaskDto) {
    return this.prisma.$transaction(
      async (tx) => {
        const [project] = await tx.$queryRaw<{ key: string; archivedAt: Date | null }[]>`
        SELECT key, archived_at AS "archivedAt" FROM projects
        WHERE id = ${projectId}::uuid FOR UPDATE
      `;
        if (!project) throw new NotFoundException('Project not found');
        if (project.archivedAt)
          throw new ConflictException('Archived projects cannot receive tasks');

        const assigneeId = dto.assigneeId?.toLowerCase() ?? null;
        await this.checkTaskTeam(tx, actorId, projectId, 'LEADER', assigneeId ?? actorId);

        // The story must be an active story of this same project.
        const story = await tx.issue.findFirst({
          where: { id: storyId, projectId, type: 'STORY', archivedAt: null },
          select: { id: true },
        });
        if (!story) throw new NotFoundException('Story not found');

        const issueNumber = await allocateIssueNumber(tx, projectId);
        const task = await tx.issue.create({
          data: {
            projectId,
            issueNumber,
            type: 'TASK',
            title: dto.title,
            description: dto.description || null,
            priority: dto.priority ?? 'MEDIUM',
            storyPoints: dto.storyPoints ?? null,
            parentStoryId: storyId,
            assigneeId,
          },
          select: taskSelect,
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'TASK_CREATED',
            targetType: 'TASK',
            targetId: task.id,
            metadata: { projectId, storyId, issueNumber },
          },
        });
        if (assigneeId) {
          await this.logAssignment(tx, actorId, projectId, task.id, null, assigneeId);
        }
        return taskView(task, project.key);
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
    );
  }

  async updateTaskPriority(
    actorId: string,
    projectId: string,
    taskId: string,
    dto: UpdateTaskPriorityDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const key = await this.checkTaskTeam(tx, actorId, projectId, 'LEADER');
      const where = { id: taskId, projectId, type: 'TASK', archivedAt: null };
      const task = await tx.issue.findFirst({ where, select: { priority: true, status: true, id: true } });
      if (!task) throw new NotFoundException('Task not found');
      if (task.status === 'DONE') throw new ConflictException('Completed tasks are read-only.');
      if (dto.expectedPriority && task.priority !== dto.expectedPriority) {
        throw new ConflictException('Priority changed. Check the refreshed task.');
      }
      if (task.priority !== dto.priority) {
        const changed = await tx.issue.updateMany({
          where: { ...where, priority: task.priority, status: { not: 'DONE' } },
          data: { priority: dto.priority },
        });
        if (!changed.count)
          throw new ConflictException('Task changed. Refresh and try again.');
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'TASK_PRIORITY_CHANGED',
            targetType: 'TASK',
            targetId: task.id,
            metadata: { projectId, from: task.priority, to: dto.priority },
          },
        });
      }
      return this.savedTask(tx, taskId, key);
    });
  }

  async updateTaskStatus(
    actorId: string,
    projectId: string,
    taskId: string,
    dto: UpdateTaskStatusDto,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const key = await this.checkTaskTeam(tx, actorId, projectId, 'MEMBER');
        const task = await tx.issue.findFirst({
          where: { id: taskId, projectId, type: 'TASK', archivedAt: null },
          select: taskSelect,
        });
        if (!task) throw new NotFoundException('Task not found');
        if (task.assigneeId !== actorId.toLowerCase()) {
          throw new ForbiddenException('Only the current assignee can change task progress.');
        }
        if (task.status === dto.status) return taskView(task, key);
        if (task.status === 'DONE') throw new ConflictException('Completed tasks are read-only.');

        // A former assignee must not change progress after a concurrent handoff.
        const { count } = await tx.issue.updateMany({
          where: {
            id: taskId,
            projectId,
            type: 'TASK',
            archivedAt: null,
            assigneeId: actorId,
            status: task.status,
          },
          data: { status: dto.status },
        });
        if (!count)
          throw new ConflictException('Task changed. Refresh before saving progress.');
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'TASK_STATUS_CHANGED',
            targetType: 'TASK',
            targetId: taskId,
            metadata: { projectId, from: task.status, to: dto.status },
          },
        });
        return this.savedTask(tx, taskId, key);
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
    );
  }

  async claimTask(actorId: string, projectId: string, taskId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const key = await this.checkTaskTeam(tx, actorId, projectId, 'MEMBER');
        // Atomic: only an unassigned TODO task of this project can be claimed.
        // If two people click at once, only one update matches.
        const { count } = await tx.issue.updateMany({
          where: {
            id: taskId,
            projectId,
            type: 'TASK',
            archivedAt: null,
            assigneeId: null,
            status: 'TODO',
          },
          data: { assigneeId: actorId },
        });
        if (count === 0) {
          throw new ConflictException('Task is no longer available');
        }

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'TASK_CLAIMED',
            targetType: 'TASK',
            targetId: taskId,
            metadata: { projectId },
          },
        });
        return this.savedTask(tx, taskId, key);
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
    );
  }

  private async getProjectKey(userId: string, projectId: string) {
    const visibility = await this.scope.projectReadFilter(userId);
    const project = await this.prisma.project.findFirst({
      where: { AND: [{ id: projectId }, visibility] },
      select: { key: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project.key;
  }

  async listStories(
    userId: string,
    projectId: string,
    query: SearchContentDto,
  ) {
    const projectKey = await this.getProjectKey(userId, projectId);
    const { page, limit, skip } = contentPagination(query);
    const visibility = await this.scope.storyReadFilter(userId);
    const where: Prisma.IssueWhereInput = {
      AND: [
        visibility,
        { projectId, archivedAt: null },
        searchFilter(query.search, projectKey),
      ],
    };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.issue.findMany({
          where,
          select: storySelect,
          orderBy: { issueNumber: 'asc' },
          skip,
          take: limit,
        }),
        this.prisma.issue.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: items.map((item) => storyView(item, projectKey)),
      total,
      page,
      limit,
    };
  }

  async getStory(userId: string, projectId: string, storyId: string) {
    const projectKey = await this.getProjectKey(userId, projectId);
    const visibility = await this.scope.storyReadFilter(userId);
    const record = await this.prisma.issue.findFirst({
      where: {
        AND: [visibility, { id: storyId, projectId, archivedAt: null }],
      },
      select: storySelect,
    });
    if (!record) throw new NotFoundException('Story not found');
    return storyView(record, projectKey);
  }

  async listTasks(userId: string, projectId: string, query: ListTasksDto) {
    const projectKey = await this.getProjectKey(userId, projectId);
    const { page, limit, skip } = contentPagination(query);
    const visibility = await this.scope.taskReadFilter(userId);
    const where: Prisma.IssueWhereInput = {
      AND: [
        visibility,
        {
          projectId,
          archivedAt: null,
          status: query.status,
          assigneeId: query.assigneeId,
        },
        searchFilter(query.search, projectKey),
      ],
    };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.issue.findMany({
          where,
          select: taskSelect,
          orderBy: { issueNumber: 'asc' },
          skip,
          take: limit,
        }),
        this.prisma.issue.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: items.map((item) => taskView(item, projectKey)),
      total,
      page,
      limit,
    };
  }

  async getTask(userId: string, projectId: string, taskId: string) {
    const projectKey = await this.getProjectKey(userId, projectId);
    const visibility = await this.scope.taskReadFilter(userId);
    const record = await this.prisma.issue.findFirst({
      where: { AND: [visibility, { id: taskId, projectId, archivedAt: null }] },
      select: taskSelect,
    });
    if (!record) throw new NotFoundException('Task not found');
    return taskView(record, projectKey);
  }
}
