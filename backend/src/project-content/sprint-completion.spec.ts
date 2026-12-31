import 'reflect-metadata';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { validate } from 'class-validator';
import { PERMISSION_KEY } from '../auth/require-permission.decorator';
import type { PrismaService } from '../prisma/prisma.service';
import { CompleteSprintDto, UpdateSprintDto } from './dto/sprint.dto';
import { SprintsController } from './sprints.controller';
import { SprintsService } from './sprints.service';

describe('Sprint completion', () => {
  const projectId = '550e8400-e29b-41d4-a716-446655440001';
  const sprintId = '550e8400-e29b-41d4-a716-446655440002';
  const next = '550e8400-e29b-41d4-a716-446655440003';
  const leader = '550e8400-e29b-41d4-a716-446655440004';
  const project = { type: 'SCRUM', archivedAt: null };
  const tasks = [
    { id: 'a', status: 'DONE', points: 2, committed: true },
    { id: 'b', status: 'IN_REVIEW', points: 3, committed: true },
  ];

  function setup() {
    const fn = () => jest.fn<(...args: unknown[]) => Promise<unknown>>();
    const tx = {
      $queryRaw: fn().mockResolvedValueOnce([project]).mockResolvedValueOnce(tasks),
      sprint: {
        findFirst: fn().mockResolvedValueOnce({ status: 'ACTIVE' }).mockResolvedValue({ id: next }),
        update: fn(),
      },
      issue: { findFirst: fn(), findMany: fn() },
      sprintIssue: { create: fn(), updateMany: fn().mockResolvedValue({ count: 1 }), createMany: fn() },
      sprintCompletionSnapshot: { create: fn() },
      auditLog: {
        create: fn(), createMany: fn(),
        findFirst: fn().mockResolvedValue({ metadata: {
          commitment: tasks.map(({ id, points }) => ({ issueId: id, points })),
        } }),
      },
    };
    const db = {
      $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
      sprint: { findFirst: fn().mockResolvedValue({ id: sprintId, status: 'COMPLETED' }) },
      sprintIssue: { findMany: fn().mockResolvedValue([]) },
      auditLog: { findFirst: fn().mockResolvedValue({ metadata: {
        taskDetails: { b: { priority: 'LOW', title: 'At close', assigneeId: null } },
      } }) },
      sprintCompletionSnapshot: { findUnique: fn().mockResolvedValue({
        issueSnapshots: tasks.map(({ id, status, points }) => ({
          finalStatus: status, points, committed: true,
          issue: { id, title: 'Current', assigneeId: leader, priority: 'HIGH', sprintIssues: [] },
        })),
      }) },
    };
    const service = new SprintsService(db as unknown as PrismaService);
    const finish = (dto: CompleteSprintDto = {}) => service.completeSprint(leader, projectId, sprintId, dto);
    return { tx, finish, service };
  }

  it('uses the owning sprint leader permission and validates the payload', async () => {
    const handler = Reflect.get(SprintsController.prototype, 'complete');
    expect(Reflect.getMetadata(PERMISSION_KEY, handler)).toEqual({
      action: 'sprint:manage', source: { param: 'sprintId' },
    });
    const invalid = Object.assign(new CompleteSprintDto(), { destination: 'DELETE', targetSprintId: 'bad' });
    expect(await validate(invalid)).toHaveLength(2);
  });

  it('validates task changes and rejects conflicting selections', async () => {
    const invalid = Object.assign(new UpdateSprintDto(), { addTaskIds: [next, next], removeTaskIds: ['bad'] });
    expect(await validate(invalid)).toHaveLength(2);
    const { service } = setup();
    await expect(service.updateSprint(leader, projectId, sprintId, { addTaskIds: [next], removeTaskIds: [next] }))
      .rejects.toThrow(BadRequestException);
  });

  it.each(['ACTIVE', 'PLANNED'])('saves additions and returns for a %s sprint', async (status) => {
    const { tx, service } = setup();
    tx.sprint.findFirst.mockReset().mockResolvedValue({ status });
    tx.issue.findMany.mockResolvedValue([
      { id: 'a', status: 'TODO', sprintIssues: [] },
      { id: 'b', status: 'IN_PROGRESS', sprintIssues: [{ sprintId }] },
    ]);
    await service.updateSprint(leader, projectId, sprintId, { addTaskIds: ['a'], removeTaskIds: ['b'] });
    expect(tx.sprintIssue.createMany).toHaveBeenCalledWith({
      data: [{ sprintId, issueId: 'a', committed: status === 'PLANNED' }],
    });
    expect(tx.sprintIssue.updateMany).toHaveBeenCalledWith({
      where: { sprintId, issueId: { in: ['b'] }, removedAt: null }, data: { removedAt: expect.any(Date) },
    });
    expect(tx.auditLog.createMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    { id: 'b', status: 'DONE', sprintIssues: [{ sprintId }] },
    { id: 'b', status: 'TODO', sprintIssues: [{ sprintId: next }] },
    { id: 'b', status: 'TODO', sprintIssues: [] },
  ])('rejects a stale removal before writing any part of the edit', async (task) => {
    const { tx, service } = setup();
    tx.issue.findMany.mockResolvedValue([{ id: 'a', status: 'TODO', sprintIssues: [] }, task]);
    await expect(service.updateSprint(leader, projectId, sprintId, {
      name: 'Changed', addTaskIds: ['a'], removeTaskIds: ['b'],
    })).rejects.toThrow(ConflictException);
    expect(tx.sprintIssue.createMany).not.toHaveBeenCalled();
    expect(tx.sprintIssue.updateMany).not.toHaveBeenCalled();
    expect(tx.sprint.update).not.toHaveBeenCalled();
  });

  it('rejects completed tasks in sprint allocation and removal', async () => {
    const add = setup();
    add.tx.$queryRaw.mockReset().mockResolvedValueOnce([project]).mockResolvedValueOnce([{ status: 'ACTIVE' }]);
    add.tx.issue.findMany.mockResolvedValue(tasks);
    await expect(add.service.addTasks(leader, projectId, sprintId, { taskIds: ['a', 'b'] }))
      .rejects.toThrow(ConflictException);
    expect(add.tx.sprintIssue.createMany).not.toHaveBeenCalled();

    const remove = setup();
    remove.tx.issue.findFirst.mockResolvedValue(tasks[0]);
    await expect(remove.service.removeTask(leader, projectId, sprintId, 'a'))
      .rejects.toThrow(ConflictException);
    expect(remove.tx.sprintIssue.updateMany).not.toHaveBeenCalled();
  });

  it('moves only unfinished tasks and keeps the original progress and points', async () => {
    const { tx, finish } = setup();
    const result = await finish({ destination: 'SPRINT', targetSprintId: next });
    expect(tx.sprint.findFirst).toHaveBeenLastCalledWith({
      where: { id: next, projectId, status: 'PLANNED' }, select: { id: true },
    });
    expect(tx.sprintIssue.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sprintId, issueId: { in: ['b'] }, removedAt: null },
    }));
    expect(tx.sprintIssue.createMany).toHaveBeenCalledWith({ data: [{ sprintId: next, issueId: 'b' }] });
    expect(tx.sprintCompletionSnapshot.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ sprintId, committedPoints: 5, completedPoints: 2, remainingPoints: 3 }),
    }));
    expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
    expect(result.progress).toMatchObject({ total: 2, done: 1, percentComplete: 50 });
  });

  it('uses the frozen task list after carry-forward and subsequent edits', async () => {
    const { service } = setup();
    const result = await service.getSprint(projectId, sprintId);
    expect(result.tasks).toHaveLength(2);
    expect(result.tasks[1]).toMatchObject({
      id: 'b', title: 'At close', assigneeId: null, priority: 'LOW', storyPoints: 3, status: 'IN_REVIEW',
    });
  });

  it('keeps points from removed work and excludes mid-sprint additions from commitment', async () => {
    const { tx, finish } = setup();
    tx.auditLog.findFirst.mockResolvedValue({ metadata: { commitment: [
      { issueId: 'a', points: 2 }, { issueId: 'removed', points: 8 },
    ] } });
    await finish({ destination: 'BACKLOG' });
    expect(tx.sprintCompletionSnapshot.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        committedPoints: 10, completedPoints: 2, remainingPoints: 3,
        issueSnapshots: { createMany: { data: expect.arrayContaining([
          expect.objectContaining({ issueId: 'b', committed: false }),
        ]) } },
      }),
    }));
  });

  it('rejects a closed or unrelated destination before changing the source', async () => {
    const { tx, service } = setup();
    tx.issue.findFirst.mockResolvedValue(tasks[1]);
    tx.sprint.findFirst.mockResolvedValue(null);
    await expect(service.moveTask(leader, projectId, sprintId, 'b', next)).rejects.toThrow(ConflictException);
    expect(tx.sprintIssue.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('moves work and writes both audit events in one transaction', async () => {
    const { tx, service } = setup();
    tx.issue.findFirst.mockResolvedValue(tasks[1]);
    tx.sprint.findFirst.mockResolvedValue({ id: next, status: 'ACTIVE' });
    await service.moveTask(leader, projectId, sprintId, 'b', next);
    expect(tx.sprintIssue.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.sprintIssue.create).toHaveBeenCalledWith({
      data: { sprintId: next, issueId: 'b', committed: false },
    });
    expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
  });

  it('closes membership without deleting or reassigning work for backlog', async () => {
    const { tx, finish } = setup();
    await finish({ destination: 'BACKLOG' });
    expect(tx.sprintIssue.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.sprintIssue.createMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'SPRINT_COMPLETED', targetId: sprintId, actorId: leader }),
    });
  });

  it('requires an explicit move when tasks remain and validates the target', async () => {
    await expect(setup().finish()).rejects.toThrow(ConflictException);
    await expect(setup().finish({ destination: 'SPRINT' })).rejects.toThrow(BadRequestException);
    await expect(setup().finish({ destination: 'BACKLOG', targetSprintId: next })).rejects.toThrow(BadRequestException);
    const { tx, finish } = setup();
    tx.sprint.findFirst.mockResolvedValue(null);
    await expect(finish({ destination: 'SPRINT', targetSprintId: next })).rejects.toThrow(BadRequestException);
    expect(tx.sprint.update).not.toHaveBeenCalled();
  });

  it('cannot bypass unfinished work by starting a different sprint', async () => {
    const { tx, service } = setup();
    tx.sprint.findFirst.mockReset().mockResolvedValueOnce({ status: 'PLANNED' }).mockResolvedValueOnce({ id: sprintId });
    await expect(service.startSprint(leader, projectId, next)).rejects.toThrow(ConflictException);
    expect(tx.sprint.update).not.toHaveBeenCalled();
  });

  it('allows closing the last finished sprint without creating a successor', async () => {
    const { tx, finish } = setup();
    tx.$queryRaw.mockReset().mockResolvedValueOnce([project]).mockResolvedValueOnce([tasks[0]]);
    await finish();
    expect(tx.sprint.update).toHaveBeenCalledTimes(1);
    expect(tx.sprintIssue.updateMany).not.toHaveBeenCalled();
  });

  it('rejects stale leadership, archived projects, wrong projects and double completion', async () => {
    const former = setup();
    former.tx.$queryRaw.mockReset().mockResolvedValue([]);
    await expect(former.finish()).rejects.toThrow(ForbiddenException);
    const archived = setup();
    archived.tx.$queryRaw.mockReset().mockResolvedValue([{ ...project, archivedAt: new Date() }]);
    await expect(archived.finish()).rejects.toThrow(ConflictException);
    const wrong = setup();
    wrong.tx.sprint.findFirst.mockReset().mockResolvedValue(null);
    await expect(wrong.finish()).rejects.toThrow(NotFoundException);
    const duplicate = setup();
    duplicate.tx.sprint.findFirst.mockReset().mockResolvedValue({ status: 'COMPLETED' });
    await expect(duplicate.finish()).rejects.toThrow(ConflictException);
    expect(duplicate.tx.sprintCompletionSnapshot.create).not.toHaveBeenCalled();
  });
});
