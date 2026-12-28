import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TeamScopeService } from '../auth/team-scope.service';
import type {
  CreateStoryDto,
  CreateTaskDto,
  ListTasksDto,
  SearchContentDto,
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

function storyView(record: StoryRecord, projectKey: string) {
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

    async createTask(
    actorId: string,
    projectId: string,
    storyId: string,
    dto: CreateTaskDto,
  ) {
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
          throw new ConflictException('Archived projects cannot receive tasks');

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
        return taskView(task, project.key);
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
    );
  }

  async updateTaskStatus(
    actorId: string,
    projectId: string,
    taskId: string,
    dto: UpdateTaskStatusDto,
  ) {
    await this.prisma.$transaction(
      async (tx) => {
        const task = await tx.issue.findFirst({
          where: { id: taskId, projectId, type: 'TASK', archivedAt: null },
          select: { status: true },
        });
        if (!task) throw new NotFoundException('Task not found');
        if (task.status === dto.status) return;

        await tx.issue.update({
          where: { id: taskId },
          data: { status: dto.status },
          select: { id: true },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'TASK_STATUS_CHANGED',
            targetType: 'TASK',
            targetId: taskId,
            metadata: { projectId, from: task.status, to: dto.status },
          },
        });
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
    );
    return this.getTask(actorId, projectId, taskId);
  }
  
  async claimTask(actorId: string, projectId: string, taskId: string) {
    await this.prisma.$transaction(
      async (tx) => {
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
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
    );
    return this.getTask(actorId, projectId, taskId);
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
