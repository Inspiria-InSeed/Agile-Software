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

describe('Project team assignment API', () => {
  const originalEnv = process.env;
  const actorId = '550e8400-e29b-41d4-a716-446655440010';
  const sessionId = '550e8400-e29b-41d4-a716-446655440011';
  const studentId = '550e8400-e29b-41d4-a716-446655440012';
  const teamId = '550e8400-e29b-41d4-a716-446655440020';
  const projectId = '550e8400-e29b-41d4-a716-446655440030';

  const project = { id: projectId, owningTeamId: null, archivedAt: null };
  const team = { id: teamId, name: 'Team Alpha', leaderId: null };
  const assigned = {
    ...project, owningTeamId: teamId,
    owningTeam: { id: teamId, name: team.name },
  };

  let globalRole: 'TEACHER' | 'STUDENT';
  let app: INestApplication;
  let token: string;

  const tx = {
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
    project: {
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    },
    team: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>() },
    teamMembership: {
      createMany: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      findMany: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
    },
    auditLog: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>() },
  };
  const prisma = {
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
    $executeRaw: jest.fn<(...args: unknown[]) => Promise<number>>(),
    user: { findUnique: jest.fn(async () => ({ globalRole, status: 'ACTIVE' })) },
    project: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
        where.id === projectId ? { owningTeamId: null } : null),
    },
    $transaction: jest.fn(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)),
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
    prisma.$queryRaw.mockResolvedValue([{ id: sessionId }]);
    tx.$queryRaw.mockReset();
    tx.project.findFirst.mockReset().mockResolvedValue(null);
    tx.project.update.mockReset().mockResolvedValue(assigned);
    tx.team.create.mockReset().mockResolvedValue(team);
    tx.teamMembership.createMany.mockReset().mockResolvedValue({ count: 1 });
    tx.teamMembership.findMany.mockReset().mockResolvedValue([]);
    tx.auditLog.create.mockReset().mockResolvedValue({});
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  const assign = (body: Record<string, unknown> = { teamId }) =>
    request(app.getHttpServer()).patch(`/api/projects/${projectId}/team`)
      .set('Authorization', `Bearer ${token}`).send(body);
  const createAndAssign = (body: Record<string, unknown>) =>
    request(app.getHttpServer()).post(`/api/projects/${projectId}/team`)
      .set('Authorization', `Bearer ${token}`).send(body);
  const lockFree = () =>
    tx.$queryRaw.mockResolvedValueOnce([project]).mockResolvedValueOnce([{ id: teamId }]);

  it('assigns a free team and records the teacher audit event', async () => {
    lockFree();
    await assign().expect(200).expect(assigned);
    expect(tx.project.findFirst).toHaveBeenCalledWith({
      where: { owningTeamId: teamId, archivedAt: null }, select: { id: true },
    });
    expect(tx.project.update).toHaveBeenCalledWith({
      where: { id: projectId },
      data: { owningTeamId: teamId },
      include: { owningTeam: { select: { id: true, name: true } } },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId, action: 'PROJECT_TEAM_ASSIGNED', targetType: 'PROJECT',
        targetId: projectId, metadata: { teamId },
      },
    });
  });

  it('rejects an already assigned or archived project', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ ...project, owningTeamId: teamId }]);
    await assign().expect(409);
    tx.$queryRaw.mockResolvedValueOnce([{ ...project, archivedAt: new Date() }]);
    await assign().expect(409);
    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it('rejects occupied or nonexistent teams', async () => {
    lockFree();
    tx.project.findFirst.mockResolvedValueOnce({ id: 'another-project' });
    await assign().expect(409);
    tx.$queryRaw.mockResolvedValueOnce([project]).mockResolvedValueOnce([]);
    await assign().expect(404);
    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it('handles a database uniqueness violation without recording a false assignment', async () => {
    lockFree();
    tx.project.update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError(
      'Unique constraint', { code: 'P2002', clientVersion: '7.10.1' },
    ));
    await assign().expect(409);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('creates the team, memberships and assignment in one transaction', async () => {
    tx.$queryRaw.mockResolvedValueOnce([project]).mockResolvedValueOnce([
      { id: studentId, globalRole: 'STUDENT', status: 'ACTIVE' },
    ]);
    await createAndAssign({ name: 'Team Alpha', studentIds: [studentId] })
      .expect(201).expect(assigned);
    expect(tx.team.create).toHaveBeenCalledWith({ data: { name: 'Team Alpha', leaderId: null } });
    expect(tx.teamMembership.createMany).toHaveBeenCalledWith({
      data: [{ teamId, userId: studentId, role: 'MEMBER' }],
    });
    expect(tx.project.update).toHaveBeenCalledTimes(1);
    expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid selected students without creating a team or assigning it', async () => {
    tx.$queryRaw.mockResolvedValueOnce([project]).mockResolvedValueOnce([]);
    await createAndAssign({ name: 'Team Alpha', studentIds: [studentId] }).expect(400);
    expect(tx.team.create).not.toHaveBeenCalled();
    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it('rejects create-and-assign if a selected student belongs to any team', async () => {
    tx.$queryRaw.mockResolvedValueOnce([project]).mockResolvedValueOnce([
      { id: studentId, globalRole: 'STUDENT', status: 'ACTIVE' },
    ]);
    tx.teamMembership.findMany.mockResolvedValue([{ userId: studentId }]);
    await createAndAssign({ name: 'Team Alpha', studentIds: [studentId] }).expect(409);
    expect(tx.team.create).not.toHaveBeenCalled();
    expect(tx.project.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('rejects create-and-assign if a competing write violates membership uniqueness', async () => {
    tx.$queryRaw.mockResolvedValueOnce([project]).mockResolvedValueOnce([
      { id: studentId, globalRole: 'STUDENT', status: 'ACTIVE' },
    ]);
    tx.teamMembership.createMany.mockRejectedValue(new Prisma.PrismaClientKnownRequestError(
      'Unique constraint', { code: 'P2002', clientVersion: '7.10.1' },
    ));
    await createAndAssign({ name: 'Team Alpha', studentIds: [studentId] }).expect(409);
    expect(tx.project.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('does not create a new team for an already assigned project', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ ...project, owningTeamId: teamId }]);
    await createAndAssign({ name: 'Team Alpha' }).expect(409);
    expect(tx.team.create).not.toHaveBeenCalled();
  });

  it('rejects non-teachers and unauthenticated requests', async () => {
    globalRole = 'STUDENT';
    await assign().expect(404);
    await createAndAssign({ name: 'Team Alpha' }).expect(404);
    await request(app.getHttpServer()).patch(`/api/projects/${projectId}/team`)
      .send({ teamId }).expect(401);
    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it('rejects malformed team IDs and attempts to supply extra project fields', async () => {
    await assign({ teamId: 'invalid' }).expect(400);
    await assign({ teamId, owningTeamId: teamId }).expect(400);
    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it('does not claim successful create-and-assign if assignment auditing fails', async () => {
    tx.$queryRaw.mockResolvedValueOnce([project]);
    tx.auditLog.create.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('Audit failed'));
    await createAndAssign({ name: 'Team Alpha' }).expect(500);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
