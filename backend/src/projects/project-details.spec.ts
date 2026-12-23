import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';
import request from 'supertest';

import { AppModule } from '../app.module';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service';
import { TokenService } from '../auth/token.service';
import { PrismaService } from '../prisma/prisma.service';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';

describe('Project details API', () => {
  const originalEnv = process.env;

  const userId = '550e8400-e29b-41d4-a716-446655440010';
  const sessionId = '550e8400-e29b-41d4-a716-446655440011';
  const teamId = '550e8400-e29b-41d4-a716-446655440020';

  const assignedProject = {
    id: '550e8400-e29b-41d4-a716-446655440030',
    title: 'Agile Software',
    key: 'AS',
    owningTeamId: teamId,
    owningTeam: {
      id: teamId,
      name: 'Team Alpha',
    },
  };

  const unassignedProject = {
    id: '550e8400-e29b-41d4-a716-446655440031',
    title: 'Campus App',
    key: 'CA',
    owningTeamId: null,
    owningTeam: null,
  };

  const memberFilter = {
    owningTeam: {
      memberships: {
        some: { userId },
      },
    },
  };

  let app: INestApplication;
  let token: string;
  let globalRole: 'TEACHER' | 'STUDENT';

  let isMember: boolean;
  const findFirst = jest.fn<(...args: unknown[]) => Promise<unknown>>();
  const findUnique = jest.fn(async ({ where }: { where: { id: string } }) => {
    if (where.id === assignedProject.id) return { owningTeamId: teamId };
    if (where.id === unassignedProject.id) return { owningTeamId: null };
    return null;
  });

  const prisma = {
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
    $executeRaw: jest.fn<(...args: unknown[]) => Promise<number>>(),
    user: { findUnique: jest.fn(async () => ({ globalRole, status: 'ACTIVE' })) },
    project: { findUnique, findFirst },
    team: {
      findUnique: jest.fn(async () => ({
        leaderId: null,
        memberships: isMember ? [{ id: userId }] : [],
      })),
    },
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

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot()],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AuthRateLimitService)
      .useValue({ reserveIp: jest.fn() })
      .compile();

    app = moduleRef.createNestApplication();

    app.setGlobalPrefix('api');

    app.useGlobalFilters(new HttpExceptionFilter());

    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));

    await app.init();

    const issued = await new TokenService(
      new JwtService(),
    ).issueAccessToken(
      userId,
      sessionId,
      new Date(Date.now() + 60 * 60 * 1000),
    );

    token = issued.accessToken;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    globalRole = 'TEACHER';

    prisma.$queryRaw.mockResolvedValue([
      { id: sessionId },
    ]);

    isMember = true;
    findFirst.mockResolvedValue(assignedProject);
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  const get = (id: string) =>
    request(app.getHttpServer()).get(`/api/projects/${id}`)
      .set('Authorization', `Bearer ${token}`);

  it('returns assigned project details to the teacher', async () => {
    await get(assignedProject.id).expect(200).expect(assignedProject);
    expect(findFirst).toHaveBeenCalledWith({
      where: { AND: [{ id: assignedProject.id }, {}] },
      include: { owningTeam: { select: { id: true, name: true } } },
    });
  });

  it('returns an unassigned project to the teacher', async () => {
    findFirst.mockResolvedValue(unassignedProject);
    await get(unassignedProject.id).expect(200).expect(unassignedProject);
  });

  it('applies membership again when reading student project details', async () => {
    globalRole = 'STUDENT';
    await get(assignedProject.id).expect(200).expect(assignedProject);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { AND: [{ id: assignedProject.id }, memberFilter] },
    }));
  });

  it('denies an outsider and an unassigned project without reading details', async () => {
    globalRole = 'STUDENT';
    isMember = false;
    await get(assignedProject.id).expect(404);
    await get(unassignedProject.id).expect(404);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('returns 404 if a project becomes unavailable between checks', async () => {
    globalRole = 'STUDENT';
    findFirst.mockResolvedValue(null);
    await get(assignedProject.id).expect(404);
  });

  it('returns 404 for unknown or malformed project IDs', async () => {
    await get('550e8400-e29b-41d4-a716-446655440099').expect(404);
    await get('invalid').expect(404);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('rejects requests without authentication', async () => {
    await request(app.getHttpServer()).get(`/api/projects/${assignedProject.id}`)
      .expect(401);
    expect(findFirst).not.toHaveBeenCalled();
  });
});
