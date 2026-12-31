import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';
import request from 'supertest';
import { AppModule } from '../app.module';
import { TokenService } from '../auth/token.service';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TEAM_DETAILS_SELECT, TEAM_SUMMARY_SELECT } from './team-view';

describe('Team management API', () => {
  const originalEnv = process.env;
  const actorId = '550e8400-e29b-41d4-a716-446655440010';
  const sessionId = '550e8400-e29b-41d4-a716-446655440011';
  const studentA = '550e8400-e29b-41d4-a716-446655440012';
  const studentB = '550e8400-e29b-41d4-a716-446655440013';
  const teamId = '550e8400-e29b-41d4-a716-446655440020';

  const team = { id: teamId, name: 'Team Alpha', leaderId: null };
  let globalRole: 'TEACHER' | 'STUDENT';
  let isMember: boolean;
  let app: INestApplication;
  let token: string;

  const activeProject = {
    id: '550e8400-e29b-41d4-a716-446655440030', title: 'Agile Software', key: 'AS',
  };
  const freeRow = {
    ...team,
    leader: null,
    memberships: [{ user: { id: studentA, name: 'Student A' } }],
    projects: [],
    _count: { memberships: 1 },
  };
  const occupiedRow = {
    ...freeRow, id: '550e8400-e29b-41d4-a716-446655440021', name: 'Team Beta',
    projects: [activeProject],
  };

  const detailRow = {
    ...freeRow,
    leaderId: studentA,
    leader: { id: studentA, name: 'Student A' },
    memberships: [{
      id: '550e8400-e29b-41d4-a716-446655440055',
      userId: studentA,
      joinedAt: '2026-12-23T00:00:00.000Z',
      user: { id: studentA, name: 'Student A', status: 'ACTIVE' },
    }],
  };

  const tx = {
    issue: { count: jest.fn<(...args: unknown[]) => Promise<number>>().mockResolvedValue(0) },
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
    team: {
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    },
    teamMembership: {
      createMany: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      findMany: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
      deleteMany: jest.fn<(...args: unknown[]) => Promise<{ count: number }>>(),
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    },
    auditLog: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>() },
  };

  const prisma = {
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
    $executeRaw: jest.fn<(...args: unknown[]) => Promise<number>>(),
    user: { findUnique: jest.fn(async () => ({ globalRole, status: 'ACTIVE' })) },
    team: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
        where.id === teamId
          ? { id: teamId, leaderId: studentA, memberships: isMember ? [{ id: actorId }] : [] }
          : null,
      ),
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      findMany: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
      count: jest.fn<(...args: unknown[]) => Promise<number>>(),
    },
    $transaction: jest.fn(async (
      work: ((client: typeof tx) => Promise<unknown>) | Promise<unknown>[],
    ) => typeof work === 'function' ? work(tx) : Promise.all(work)),
  };

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      LOGIN_ENABLED: 'true',
      REGISTRATION_ENABLED: 'false',
      PORT: '3000',
      CORS_ORIGINS: 'http://localhost:5173',
      JWT_SECRET: 'ab'.repeat(32),
      JWT_EXPIRES_IN: '15m',
      AUTH_RATE_LIMIT_SECRET: 'cd'.repeat(32),
      REGISTRATION_OTP_SECRET: 'ef'.repeat(32),
      REGISTRATION_RATE_LIMIT_SECRET: '12'.repeat(32),
    };
    prisma.$executeRaw.mockResolvedValue(0);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot()] })
      .overrideProvider(PrismaService).useValue(prisma)
      .overrideProvider(AuthRateLimitService).useValue({ reserveIp: jest.fn() })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true, forbidNonWhitelisted: true, transform: true,
    }));
    await app.init();
    const issued = await new TokenService(new JwtService()).issueAccessToken(
      actorId, sessionId, new Date(Date.now() + 60 * 60 * 1000),
    );
    token = issued.accessToken;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    globalRole = 'TEACHER';
    isMember = true;
    prisma.$queryRaw.mockResolvedValue([{ id: sessionId }]);
    tx.$queryRaw.mockReset().mockResolvedValue([
      { id: studentA, globalRole: 'STUDENT', status: 'ACTIVE' },
      { id: studentB, globalRole: 'STUDENT', status: 'ACTIVE' },
    ]);
    tx.team.create.mockReset().mockResolvedValue(team);
    tx.team.update.mockReset().mockResolvedValue(team);
    tx.teamMembership.findMany.mockReset().mockResolvedValue([]);
    tx.teamMembership.deleteMany.mockReset().mockResolvedValue({ count: 1 });
    tx.teamMembership.findUnique.mockReset().mockResolvedValue({ id: studentA });
    tx.teamMembership.updateMany.mockReset().mockResolvedValue({ count: 1 });
    tx.teamMembership.update.mockReset().mockResolvedValue({});
    tx.teamMembership.createMany.mockReset().mockResolvedValue({ count: 2 });
    tx.auditLog.create.mockReset().mockResolvedValue({});
    prisma.team.findMany.mockReset().mockResolvedValue([freeRow, occupiedRow]);
    prisma.team.count.mockReset().mockResolvedValue(2);
    prisma.team.findFirst.mockReset().mockResolvedValue(detailRow);
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  const create = (body: Record<string, unknown>) =>
    request(app.getHttpServer()).post('/api/teams')
      .set('Authorization', `Bearer ${token}`).send(body);

  it('creates a team, selected memberships and audit in one transaction', async () => {
    await create({ name: ' Team Alpha ', studentIds: [studentA, studentB] })
      .expect(201).expect({
        ...team, memberCount: 2, availability: 'FREE', activeProject: null,
      });
    expect(tx.teamMembership.findMany).toHaveBeenCalledWith({
      where: { userId: { in: [studentA, studentB] } },
      select: { userId: true },
    });
    expect(tx.team.create).toHaveBeenCalledWith({ data: { name: 'Team Alpha', leaderId: null } });
    expect(tx.teamMembership.createMany).toHaveBeenCalledWith({
      data: [
        { teamId, userId: studentA, role: 'MEMBER' },
        { teamId, userId: studentB, role: 'MEMBER' },
      ],
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId, action: 'TEAM_CREATED', targetType: 'TEAM', targetId: teamId,
        metadata: { name: team.name, studentIds: [studentA, studentB] },
      },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects creating a team when a selected student already has a membership', async () => {
    tx.teamMembership.findMany.mockResolvedValue([{ userId: studentA }]);
    await create({ name: 'Team Alpha', studentIds: [studentA, studentB] })
      .expect(409);
    expect(tx.team.create).not.toHaveBeenCalled();
    expect(tx.teamMembership.createMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('returns a conflict if the database rejects a competing membership during team creation', async () => {
    tx.teamMembership.createMany.mockRejectedValue(new Prisma.PrismaClientKnownRequestError(
      'Unique constraint', { code: 'P2002', clientVersion: '7.10.1' },
    ));
    await create({ name: 'Team Alpha', studentIds: [studentA, studentB] }).expect(409);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('allows a free team to be created without initial members', async () => {
    await create({ name: 'Team Alpha' }).expect(201).expect({
      ...team, memberCount: 0, availability: 'FREE', activeProject: null,
    });
    expect(tx.teamMembership.createMany).not.toHaveBeenCalled();
  });

  it('rejects a missing, non-student or inactive selected account', async () => {
    for (const invalid of [
      [],
      [{ id: studentA, globalRole: 'TEACHER', status: 'ACTIVE' }],
      [{ id: studentA, globalRole: 'STUDENT', status: 'PENDING' }],
      [{ id: studentA, globalRole: 'STUDENT', status: 'SUSPENDED' }],
    ]) {
      tx.$queryRaw.mockResolvedValueOnce(invalid);
      await create({ name: 'Team Alpha', studentIds: [studentA] }).expect(400);
    }
    expect(tx.team.create).not.toHaveBeenCalled();
  });

  it.each([
    { name: ' ' },
    { name: 'Team Alpha', studentIds: ['invalid'] },
    { name: 'Team Alpha', studentIds: [studentA, studentA.toUpperCase()] },
    { name: 'Team Alpha', leaderId: studentA },
  ])('rejects invalid or unsupported inputs: %j', async (body) => {
    await create(body).expect(400);
    expect(tx.team.create).not.toHaveBeenCalled();
  });

  it('requires a teacher', async () => {
    globalRole = 'STUDENT';
    await create({ name: 'Team Alpha' }).expect(403);
    expect(tx.team.create).not.toHaveBeenCalled();
    await request(app.getHttpServer()).post('/api/teams').send({ name: 'Team Alpha' }).expect(401);
  });

  it('fails the request if audit creation fails', async () => {
    tx.auditLog.create.mockRejectedValue(new Error('Audit unavailable'));
    await create({ name: 'Team Alpha' }).expect(500);
  });

  const list = (query: Record<string, unknown> = {}) =>
    request(app.getHttpServer()).get('/api/teams')
      .set('Authorization', `Bearer ${token}`).query(query);

  it('lists free and occupied teams with member previews and active project', async () => {
    await list().expect(200).expect({
      items: [
        {
          ...team, leader: null, memberCount: 1,
          memberPreview: [{ id: studentA, name: 'Student A' }],
          activeProject: null, availability: 'FREE',
        },
        {
          ...team, id: occupiedRow.id, name: occupiedRow.name, leader: null,
          memberCount: 1, memberPreview: [{ id: studentA, name: 'Student A' }],
          activeProject, availability: 'OCCUPIED',
        },
      ],
      total: 2, page: 1, limit: 10,
    });
    expect(prisma.team.findMany).toHaveBeenCalledWith({
      where: {},
      select: TEAM_SUMMARY_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: 0, take: 10,
    });
    expect(prisma.team.count).toHaveBeenCalledWith({ where: {} });
  });

  it('filters free teams using only non-archived projects and searches by name', async () => {
    const where = {
      name: { contains: 'Alpha', mode: 'insensitive' },
      projects: { none: { archivedAt: null } },
    };
    prisma.team.findMany.mockResolvedValue([freeRow]);
    prisma.team.count.mockResolvedValue(1);
    await list({ availability: 'FREE', search: ' Alpha ', page: 2, limit: 3 }).expect(200);
    expect(prisma.team.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where, skip: 3, take: 3 }),
    );
    expect(prisma.team.count).toHaveBeenCalledWith({ where });
  });

  it('filters occupied teams and their total count', async () => {
    const where = { projects: { some: { archivedAt: null } } };
    await list({ availability: 'OCCUPIED' }).expect(200);
    expect(prisma.team.count).toHaveBeenCalledWith({ where });
  });

  it.each([{ availability: 'BUSY' }, { limit: 101 }, { page: 0 }, { userId: studentA }])(
    'rejects invalid listing query: %j',
    async (query) => {
      await list(query).expect(400);
      expect(prisma.team.findMany).not.toHaveBeenCalled();
    },
  );

  it('denies the global team list to students', async () => {
    globalRole = 'STUDENT';
    await list().expect(403);
    expect(prisma.team.findMany).not.toHaveBeenCalled();
  });

  const details = (id = teamId) =>
    request(app.getHttpServer()).get(`/api/teams/${id}`)
      .set('Authorization', `Bearer ${token}`);

  it('returns team details and derives the leader role from the appointment', async () => {
    await details().expect(200).expect({
      ...team,
      leaderId: studentA,
      leader: { id: studentA, name: 'Student A' },
      memberCount: 1,
      members: [{ ...detailRow.memberships[0], role: 'LEADER' }],
      activeProject: null,
      availability: 'FREE',
    });
    expect(prisma.team.findFirst).toHaveBeenCalledWith({
      where: { AND: [{ id: teamId }, {}] },
      select: TEAM_DETAILS_SELECT,
    });
  });

  it('allows team members to read their own team only', async () => {
    globalRole = 'STUDENT';
    await details().expect(200);
    expect(prisma.team.findFirst).toHaveBeenCalledWith({
      where: { AND: [{ id: teamId }, { memberships: { some: { userId: actorId } } }] },
      select: TEAM_DETAILS_SELECT,
    });
  });

  it('denies cross-team and unknown team details', async () => {
    globalRole = 'STUDENT';
    isMember = false;
    await details().expect(404);
    await details('550e8400-e29b-41d4-a716-446655440099').expect(404);
    await details('not-a-uuid').expect(404);
    expect(prisma.team.findFirst).not.toHaveBeenCalled();
  });

  it('rechecks team visibility at retrieval time', async () => {
    globalRole = 'STUDENT';
    prisma.team.findFirst.mockResolvedValue(null);
    await details().expect(404);
  });

  const add = (studentIds: string[]) =>
    request(app.getHttpServer()).post(`/api/teams/${teamId}/members`)
      .set('Authorization', `Bearer ${token}`).send({ studentIds });

  const remove = (studentId: string) =>
    request(app.getHttpServer()).delete(`/api/teams/${teamId}/members/${studentId}`)
      .set('Authorization', `Bearer ${token}`);

  it('adds active students and records the membership audit', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]);
    await add([studentA, studentB]).expect(201).expect({
      teamId, addedStudentIds: [studentA, studentB],
    });
    expect(tx.teamMembership.createMany).toHaveBeenCalledWith({
      data: [
        { teamId, userId: studentA, role: 'MEMBER' },
        { teamId, userId: studentB, role: 'MEMBER' },
      ],
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId, action: 'TEAM_MEMBERS_ADDED', targetType: 'TEAM',
        targetId: teamId, metadata: { studentIds: [studentA, studentB] },
      },
    });
  });

  it('rejects adding a student already in any team without changing membership', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]);
    tx.teamMembership.findMany.mockResolvedValue([{ userId: studentA }]);
    await add([studentA, studentB]).expect(409);
    expect(tx.teamMembership.findMany).toHaveBeenCalledWith({
      where: { userId: { in: [studentA, studentB] } },
      select: { userId: true },
    });
    expect(tx.teamMembership.createMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('returns a conflict if the database rejects a competing membership during addition', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]);
    tx.teamMembership.createMany.mockRejectedValue(new Prisma.PrismaClientKnownRequestError(
      'Unique constraint', { code: 'P2002', clientVersion: '7.10.1' },
    ));
    await add([studentA, studentB]).expect(409);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('permits adding a student once their previous membership is removed', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]);
    await remove(studentA).expect(204);
    tx.$queryRaw.mockResolvedValueOnce([team]).mockResolvedValueOnce([
      { id: studentA, globalRole: 'STUDENT', status: 'ACTIVE' },
    ]);
    tx.teamMembership.findMany.mockResolvedValue([]);
    await add([studentA]).expect(201);
    expect(tx.teamMembership.createMany).toHaveBeenCalledWith({
      data: [{ teamId, userId: studentA, role: 'MEMBER' }],
    });
  });

  it('rejects nonexistent or inactive students and empty additions', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]).mockResolvedValueOnce([]);
    await add([studentA]).expect(400);
    await add([]).expect(400);
    expect(tx.teamMembership.createMany).not.toHaveBeenCalled();
  });

  it('keeps the membership and leader appointment until open work is reassigned', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ ...team, leaderId: studentA }]);
    tx.issue.count.mockResolvedValueOnce(1);
    await remove(studentA).expect(409);
    expect(tx.issue.count).toHaveBeenCalledWith({ where: {
      assigneeId: studentA, type: 'TASK', status: { not: 'DONE' }, archivedAt: null,
      project: { owningTeamId: teamId, archivedAt: null },
    } });
    expect(tx.teamMembership.deleteMany).not.toHaveBeenCalled();
    expect(tx.team.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('removes a member without deleting the account or changing another leader', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ ...team, leaderId: studentB }]);
    await remove(studentA).expect(204);
    expect(tx.teamMembership.deleteMany).toHaveBeenCalledWith({ where: { teamId, userId: studentA } });
    expect(tx.team.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId, action: 'TEAM_MEMBER_REMOVED', targetType: 'TEAM',
        targetId: teamId, metadata: { studentId: studentA, leaderRemoved: false },
      },
    });
  });

  it('clears the appointment when removing the current leader', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ ...team, leaderId: studentA }]);
    await remove(studentA.toUpperCase()).expect(204);
    expect(tx.team.update).toHaveBeenCalledWith({ where: { id: teamId }, data: { leaderId: null } });
  });

  it('rejects removing a non-member', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]);
    tx.teamMembership.deleteMany.mockResolvedValue({ count: 0 });
    await remove(studentA).expect(404);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('denies membership changes to students even in their team', async () => {
    globalRole = 'STUDENT';
    await add([studentA]).expect(403);
    await remove(studentA).expect(403);
    expect(tx.teamMembership.createMany).not.toHaveBeenCalled();
    expect(tx.teamMembership.deleteMany).not.toHaveBeenCalled();
  });

  const appoint = (studentId: string) =>
    request(app.getHttpServer()).patch(`/api/teams/${teamId}/leader`)
      .set('Authorization', `Bearer ${token}`).send({ studentId });

  it('appoints an existing active student as leader and records the audit', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]).mockResolvedValueOnce([
      { id: studentA, globalRole: 'STUDENT', status: 'ACTIVE' },
    ]);
    await appoint(studentA).expect(200).expect({ teamId, leaderId: studentA });
    expect(tx.teamMembership.update).toHaveBeenCalledWith({
      where: { teamId_userId: { teamId, userId: studentA } },
      data: { role: 'LEADER' },
    });
    expect(tx.team.update).toHaveBeenCalledWith({ where: { id: teamId }, data: { leaderId: studentA } });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId, action: 'TEAM_LEADER_APPOINTED', targetType: 'TEAM', targetId: teamId,
        metadata: { previousLeaderId: null, leaderId: studentA },
      },
    });
  });

  it('demotes the previous leader when appointing a replacement', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ ...team, leaderId: studentA }]).mockResolvedValueOnce([
      { id: studentB, globalRole: 'STUDENT', status: 'ACTIVE' },
    ]);
    await appoint(studentB).expect(200).expect({ teamId, leaderId: studentB });
    expect(tx.teamMembership.updateMany).toHaveBeenCalledWith({
      where: { teamId, role: 'LEADER', userId: { not: studentB } },
      data: { role: 'MEMBER' },
    });
    expect(tx.team.update).toHaveBeenCalledWith({ where: { id: teamId }, data: { leaderId: studentB } });
  });

  it('rejects appointing a non-member', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]);
    tx.teamMembership.findUnique.mockResolvedValue(null);
    await appoint(studentA).expect(400);
    expect(tx.team.update).not.toHaveBeenCalled();
  });

  it('rejects appointing an inactive student member', async () => {
    tx.$queryRaw.mockResolvedValueOnce([team]).mockResolvedValueOnce([
      { id: studentA, globalRole: 'STUDENT', status: 'SUSPENDED' },
    ]);
    await appoint(studentA).expect(400);
    expect(tx.team.update).not.toHaveBeenCalled();
  });

  it('rejects malformed leader IDs and student appointment attempts', async () => {
    await appoint('invalid').expect(400);
    globalRole = 'STUDENT';
    await appoint(studentA).expect(403);
    expect(tx.team.update).not.toHaveBeenCalled();
  });
});
