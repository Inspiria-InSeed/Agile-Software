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

describe('Project listing API', () => {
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

  const findMany =
    jest.fn<(...args: unknown[]) => Promise<unknown[]>>();

  const count =
    jest.fn<(...args: unknown[]) => Promise<number>>();

  const prisma = {
    $queryRaw:
      jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),

    $executeRaw:
      jest.fn<(...args: unknown[]) => Promise<number>>(),

    user: {
      findUnique: jest.fn(async () => ({
        globalRole,
        status: 'ACTIVE',
      })),
    },

    project: { findMany, count },

    $transaction: jest.fn(
      async (queries: Promise<unknown>[]) =>
        Promise.all(queries),
    ),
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

    findMany.mockResolvedValue([
      assignedProject,
      unassignedProject,
    ]);

    count.mockResolvedValue(2);
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  const list = (query: Record<string, unknown> = {}) =>
    request(app.getHttpServer())
      .get('/api/projects')
      .set('Authorization', `Bearer ${token}`)
      .query(query);

  it('lists assigned and unassigned projects for teachers', async () => {
    await list().expect(200).expect({
      items: [assignedProject, unassignedProject],
      total: 2,
      page: 1,
      limit: 10,
    });

    expect(findMany).toHaveBeenCalledWith({
      where: {},
      include: {
        owningTeam: {
          select: { id: true, name: true },
        },
      },
      orderBy: [
        { createdAt: 'desc' },
        { id: 'asc' },
      ],
      skip: 0,
      take: 10,
    });

    expect(count).toHaveBeenCalledWith({ where: {} });
  });

  it('scopes both list results and total to student team membership', async () => {
    globalRole = 'STUDENT';

    findMany.mockResolvedValue([assignedProject]);
    count.mockResolvedValue(1);

    await list().expect(200).expect({
      items: [assignedProject],
      total: 1,
      page: 1,
      limit: 10,
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: memberFilter,
      }),
    );

    expect(count).toHaveBeenCalledWith({
      where: memberFilter,
    });
  });

  it('combines search and membership filtering with pagination', async () => {
    globalRole = 'STUDENT';

    const where = {
      AND: [
        memberFilter,
        {
          OR: [
            {
              title: {
                contains: 'Agile',
                mode: 'insensitive',
              },
            },
            {
              key: {
                contains: 'Agile',
                mode: 'insensitive',
              },
            },
          ],
        },
      ],
    };

    findMany.mockResolvedValue([]);
    count.mockResolvedValue(1);

    await list({
      search: ' Agile ',
      page: 2,
      limit: 5,
    }).expect(200).expect({
      items: [],
      total: 1,
      page: 2,
      limit: 5,
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        skip: 5,
        take: 5,
      }),
    );

    expect(count).toHaveBeenCalledWith({ where });
  });

  it('returns an empty list when there are no accessible projects', async () => {
    globalRole = 'STUDENT';

    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);

    await list().expect(200).expect({
      items: [],
      total: 0,
      page: 1,
      limit: 10,
    });
  });

  it.each([
    { page: 0 },
    { page: 'abc' },
    { page: 214748365, limit: 100 },
    { limit: 0 },
    { limit: 101 },
    { userId },
  ])('rejects invalid query: %j', async (query) => {
    await list(query).expect(400);

    expect(findMany).not.toHaveBeenCalled();
    expect(count).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated requests', async () => {
    await request(app.getHttpServer())
      .get('/api/projects')
      .expect(401);

    expect(findMany).not.toHaveBeenCalled();
  });
});