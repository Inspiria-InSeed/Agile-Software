import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';
import request from 'supertest';

import { AppModule } from '../app.module';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service';
import { TokenService } from '../auth/token.service';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';

describe('Project creation API', () => {
  const originalEnv = process.env;

  const userId = '550e8400-e29b-41d4-a716-446655440010';
  const sessionId = '550e8400-e29b-41d4-a716-446655440011';

  const project = {
    id: '550e8400-e29b-41d4-a716-446655440030',
    key: 'AS',
    title: 'Agile Software',
    description: null,
    type: 'SCRUM',
    owningTeamId: null,
  };

  let app: INestApplication;
  let token: string;
  let globalRole: 'TEACHER' | 'STUDENT';

  const projectCreate =
    jest.fn<(...args: unknown[]) => Promise<unknown>>();

  const auditCreate =
    jest.fn<(...args: unknown[]) => Promise<unknown>>();

  const tx = {
    project: { create: projectCreate },
    auditLog: { create: auditCreate },
  };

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

    $transaction: jest.fn(
      async (work: (client: typeof tx) => Promise<unknown>) =>
        work(tx),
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

    projectCreate.mockReset().mockResolvedValue(project);
    auditCreate.mockReset().mockResolvedValue({});
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  const submit = (body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/projects')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  it('creates an unassigned project and records the teacher audit event', async () => {
    await submit({
      title: '  Agile Software  ',
      key: ' as ',
    })
      .expect(201)
      .expect(project);

    expect(projectCreate).toHaveBeenCalledWith({
      data: {
        title: 'Agile Software',
        key: 'AS',
        description: null,
        type: 'SCRUM',
        owningTeamId: null,
      },
    });

    expect(auditCreate).toHaveBeenCalledWith({
      data: {
        actorId: userId,
        action: 'PROJECT_CREATED',
        targetType: 'PROJECT',
        targetId: project.id,
        metadata: {
          key: 'AS',
          title: 'Agile Software',
          type: 'SCRUM',
        },
      },
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('accepts Kanban and a description', async () => {
    projectCreate.mockResolvedValue({
      ...project,
      type: 'KANBAN',
      description: 'Student project',
    });

    await submit({
      title: 'Agile Software',
      key: 'AS',
      type: 'KANBAN',
      description: ' Student project ',
    }).expect(201);

    expect(projectCreate).toHaveBeenCalledWith({
      data: {
        title: 'Agile Software',
        key: 'AS',
        description: 'Student project',
        type: 'KANBAN',
        owningTeamId: null,
      },
    });
  });

  it('rejects unauthenticated requests', async () => {
    await request(app.getHttpServer())
      .post('/api/projects')
      .send({
        title: 'Agile Software',
        key: 'AS',
      })
      .expect(401);

    expect(projectCreate).not.toHaveBeenCalled();
  });

  it('rejects students and therefore also team leaders', async () => {
    globalRole = 'STUDENT';

    await submit({
      title: 'Agile Software',
      key: 'AS',
    }).expect(403);

    expect(projectCreate).not.toHaveBeenCalled();
  });

  it.each([
    { key: 'AS' },
    { title: 'Agile Software' },
    { title: ' ', key: 'AS' },
    { title: 'Agile Software', key: 'A S' },
    { title: 'Agile Software', key: 'AS', type: 'OTHER' },
    { title: 'Agile Software', key: 'AS', owningTeamId: sessionId },
  ])('rejects invalid input: %j', async (body) => {
    await submit(body).expect(400);

    expect(projectCreate).not.toHaveBeenCalled();
  });

  it('returns 409 for a duplicate normalized project key', async () => {
    projectCreate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'Unique constraint',
        {
          code: 'P2002',
          clientVersion: '7.10.1',
        },
      ),
    );

    await submit({
      title: 'Duplicate project',
      key: 'as',
    }).expect(409);

    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('does not report successful creation when auditing fails', async () => {
    auditCreate.mockRejectedValue(new Error('Audit failed'));

    await submit({
      title: 'Agile Software',
      key: 'AS',
    }).expect(500);
  });
});