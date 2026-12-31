import 'reflect-metadata';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { validate } from 'class-validator';
import { PERMISSION_KEY } from '../auth/require-permission.decorator';
import type { TeamScopeService } from '../auth/team-scope.service';
import type { PrismaService } from '../prisma/prisma.service';
import { AssignTaskDto, UpdateTaskPriorityDto } from './dto/project-content.dto';
import { IssuesController } from './issues.controller';
import { IssuesService } from './issues.service';

function permissionFor(method: keyof IssuesController): unknown {
  // Read metadata on the original handler without binding or invoking it.
  const handler = Reflect.get(IssuesController.prototype, method);
  return Reflect.getMetadata(PERMISSION_KEY, handler);
}

describe('Task ownership, priority and progress', () => {
  const leader = '550e8400-e29b-41d4-a716-446655440010';
  const member = '550e8400-e29b-41d4-a716-446655440011';
  const projectId = '550e8400-e29b-41d4-a716-446655440020';
  const taskId = '550e8400-e29b-41d4-a716-446655440030';
  const task = {
    id: taskId,
    projectId,
    issueNumber: 8,
    priority: 'MEDIUM',
    status: 'TODO',
    assigneeId: member,
    sprintIssues: [],
    storyPoints: 3,
  };

  function setup() {
    const query = jest.fn<(...args: unknown[]) => Promise<unknown>>();
    const tx = {
      $queryRaw: query,
      issue: {
        updateMany: jest.fn(async (_args: unknown) => ({ count: 1 })),
        findUniqueOrThrow: jest.fn(async () => task),
        findFirst: jest.fn(async () => task),
        create: jest.fn(async (_args: unknown) => task),
      },
      auditLog: { create: jest.fn(async (_args: unknown) => ({})) },
    };
    const db = { $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx) };
    const service = new IssuesService(db as unknown as PrismaService, {} as TeamScopeService);
    return { service, tx, query };
  }

  it('uses the task leader permission and validates both account IDs', async () => {
    expect(permissionFor('assignTask')).toEqual({
      action: 'task:assign',
      source: { param: 'taskId' },
    });
    const dto = Object.assign(new AssignTaskDto(), {
      assigneeId: member,
      expectedAssigneeId: null,
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(
      await validate(Object.assign(dto, { assigneeId: 'bad', expectedAssigneeId: 'bad' })),
    ).toHaveLength(2);
  });

  it('assigns a previously unassigned To do task and records its owner', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: leader }, { id: member }]);
    const result = await service.assignTask(leader, projectId, taskId, {
      assigneeId: member,
      expectedStatus: 'TODO',
    });
    expect(result).toMatchObject({ key: 'AS-008', assigneeId: member });
    expect(tx.issue.updateMany).toHaveBeenCalledWith({
      where: {
        id: taskId,
        projectId,
        type: 'TASK',
        archivedAt: null,
        status: 'TODO',
        assigneeId: null,
      },
      data: { assigneeId: member },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: leader,
        targetId: taskId,
        targetType: 'TASK',
        action: 'TASK_ASSIGNED',
        metadata: { projectId, previousAssigneeId: null, assigneeId: member },
      },
    });
  });

  it('rejects a stale leader or an ineligible teammate before updating', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: leader }]);
    const assign = () =>
      service.assignTask(leader, projectId, taskId, {
        assigneeId: member,
        expectedStatus: 'TODO',
      });
    await expect(assign()).rejects.toThrow(ForbiddenException);
    await expect(assign()).rejects.toThrow(BadRequestException);
    expect(tx.issue.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('does not overwrite a concurrent claim or progress change', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: leader }, { id: member }]);
    tx.issue.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.assignTask(leader, projectId, taskId, { assigneeId: member }),
    ).rejects.toThrow(ConflictException);
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: member }]);
    await expect(
      service.updateTaskStatus(member, projectId, taskId, { status: 'IN_PROGRESS' }),
    ).rejects.toThrow(ConflictException);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('compares the previous assignee when reassigning', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: leader }, { id: member }]);
    await service.assignTask(leader, projectId, taskId, {
      assigneeId: member,
      expectedAssigneeId: leader,
    });
    expect(tx.issue.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ assigneeId: leader, status: { not: 'DONE' } }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'TASK_REASSIGNED',
        metadata: { previousAssigneeId: leader, assigneeId: member, projectId },
      }),
    });
  });

  it('creates and assigns in a single transaction', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ key: 'AS', archivedAt: null }])
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: leader }, { id: member }])
      .mockResolvedValueOnce([{ issueNumber: 8 }]);
    await service.createTask(leader, projectId, 'story', {
      title: 'Test task',
      assigneeId: member,
    });
    expect(tx.issue.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ projectId, assigneeId: member }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
  });

  it('restricts priority to leaders and rejects unknown levels', async () => {
    expect(permissionFor('updateTaskPriority')).toEqual({
      action: 'task:manage',
      source: { param: 'taskId' },
    });
    const dto = Object.assign(new UpdateTaskPriorityDto(), { priority: 'URGENT' });
    expect(await validate(dto)).toHaveLength(1);
    const { service, tx, query } = setup();
    query.mockResolvedValueOnce([]);
    await expect(
      service.updateTaskPriority(member, projectId, taskId, { priority: 'HIGH' }),
    ).rejects.toThrow(ForbiddenException);
    expect(tx.issue.updateMany).not.toHaveBeenCalled();
  });

  it('changes only the priority and audits the previous and new values', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: leader }]);
    tx.issue.findUniqueOrThrow.mockResolvedValueOnce({ ...task, priority: 'HIGH' });
    const saved = await service.updateTaskPriority(leader, projectId, taskId, {
      priority: 'HIGH',
      expectedPriority: 'MEDIUM',
    });
    expect(saved).toMatchObject({ priority: 'HIGH', assigneeId: member, status: 'TODO' });
    expect(tx.issue.updateMany).toHaveBeenCalledWith({
      where: {
        id: taskId, projectId, type: 'TASK', archivedAt: null, priority: 'MEDIUM', status: { not: 'DONE' },
      },
      data: { priority: 'HIGH' },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: leader,
        action: 'TASK_PRIORITY_CHANGED',
        targetId: taskId,
        targetType: 'TASK',
        metadata: { projectId, from: 'MEDIUM', to: 'HIGH' },
      },
    });
  });

  it('rejects stale priority edits without writing an audit event', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: leader }]);
    await expect(
      service.updateTaskPriority(leader, projectId, taskId, {
        priority: 'LOW',
        expectedPriority: 'HIGH',
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.issue.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('prevents a former assignee from saving status after reassignment', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: leader }]);
    await expect(
      service.updateTaskStatus(leader, projectId, taskId, { status: 'DONE' }),
    ).rejects.toThrow(ForbiddenException);
    expect(tx.issue.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('blocks reopening, changing priority and reassigning completed tasks', async () => {
    const { service, tx, query } = setup();
    tx.issue.findFirst.mockResolvedValue({ ...task, status: 'DONE' });
    for (let i = 0; i < 3; i++) {
      query.mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
        .mockResolvedValueOnce([{ id: leader }, { id: member }]);
    }
    await expect(service.updateTaskStatus(member, projectId, taskId, { status: 'TODO' }))
      .rejects.toThrow(ConflictException);
    await expect(service.updateTaskPriority(leader, projectId, taskId, { priority: 'HIGH' }))
      .rejects.toThrow(ConflictException);
    await expect(service.assignTask(leader, projectId, taskId, {
      assigneeId: leader, expectedAssigneeId: member, expectedStatus: 'DONE',
    })).rejects.toThrow(ConflictException);
    expect(tx.issue.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('writes status only for the current assignee and observed status', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([{ id: member }]);
    tx.issue.findUniqueOrThrow.mockResolvedValueOnce({ ...task, status: 'IN_PROGRESS' });
    const saved = await service.updateTaskStatus(member, projectId, taskId, {
      status: 'IN_PROGRESS',
    });
    expect(saved).toMatchObject({ status: 'IN_PROGRESS', storyPoints: 3, assigneeId: member });
    expect(tx.issue.updateMany).toHaveBeenCalledWith({
      where: {
        id: taskId,
        projectId,
        type: 'TASK',
        archivedAt: null,
        status: 'TODO',
        assigneeId: member,
      },
      data: { status: 'IN_PROGRESS' },
    });
  });

  it('rejects a claim after team membership or project access changes', async () => {
    const { service, tx, query } = setup();
    query
      .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    await expect(service.claimTask(member, projectId, taskId)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.claimTask(member, projectId, taskId)).rejects.toThrow(
      ForbiddenException,
    );
    expect(tx.issue.updateMany).not.toHaveBeenCalled();
  });

  it('only claims unassigned To do tasks and rejects conflicting claims', async () => {
    const { service, tx, query } = setup();
    for (const user of [member, leader]) {
      query
        .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
        .mockResolvedValueOnce([{ id: user }]);
    }
    const saved = await service.claimTask(member, projectId, taskId);
    expect(saved.assigneeId).toBe(member);
    expect(tx.issue.updateMany).toHaveBeenCalledWith({
      where: {
        id: taskId,
        projectId,
        type: 'TASK',
        archivedAt: null,
        status: 'TODO',
        assigneeId: null,
      },
      data: { assigneeId: member },
    });
    tx.issue.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.claimTask(leader, projectId, taskId)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it('does not write or audit unchanged priority or progress', async () => {
    const { service, tx, query } = setup();
    for (const user of [leader, member]) {
      query
        .mockResolvedValueOnce([{ id: 'team', key: 'AS' }])
        .mockResolvedValueOnce([{ id: user }]);
    }
    await service.updateTaskPriority(leader, projectId, taskId, { priority: 'MEDIUM' });
    await service.updateTaskStatus(member, projectId, taskId, { status: 'TODO' });
    expect(tx.issue.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});
