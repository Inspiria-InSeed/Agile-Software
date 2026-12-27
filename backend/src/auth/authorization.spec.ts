/**
 * T015 HTTP integration tests with a real JWT and mocked database records.
 * Test-only routes exercise future MVP permissions without exposing demo APIs.
 */
import {
  Controller,
  Get,
  Post,
  HttpCode,
} from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { AuthRateLimitService } from './auth-rate-limit.service';
import { Authenticated } from './authenticated.decorator';
import { RequirePermission } from './require-permission.decorator';
import { Public } from './public.decorator';
import { TokenService } from './token.service';
import { TeamScopeService } from './team-scope.service';

@Controller('t015-test')
class AuthorizationTestController {
  @Public()
  @Get('public')
  publicRoute() {
    return { allowed: true };
  }

  @Authenticated()
  @Get('private')
  privateRoute() {
    return { allowed: true };
  }

  @Get('unconfigured')
  unconfiguredRoute() {
    return { allowed: true };
  }

  @RequirePermission('project:create')
  @Post('projects')
  createProject() {
    return { allowed: true };
  }

  @RequirePermission('project:read', { param: 'id' })
  @Get('projects/:id')
  readProject() {
    return { allowed: true };
  }

  @RequirePermission('story:create', { param: 'id' })
  @Post('projects/:id/stories')
  createStory() {
    return { allowed: true };
  }

  @RequirePermission('task:create', { body: 'storyId' })
  @Post('tasks')
  createTask() {
    return { allowed: true };
  }

  @RequirePermission('task:manage', { param: 'id' })
  @Post('tasks/:id/manage')
  @HttpCode(200)
  manageTask() {
    return { allowed: true };
  }

  @RequirePermission('task:read', { param: 'id' })
  @Get('tasks/:id')
  readTask() {
    return { allowed: true };
  }

  @RequirePermission('task:claim', { param: 'id' })
  @Post('tasks/:id/claim')
  @HttpCode(200)
  claimTask() {
    return { allowed: true };
  }

  @RequirePermission('task:update-progress', { param: 'id' })
  @Post('tasks/:id/progress')
  @HttpCode(200)
  updateProgress() {
    return { allowed: true };
  }

  @RequirePermission('sprint:manage', { param: 'id' })
  @Post('sprints/:id/manage')
  @HttpCode(200)
  manageSprint() {
    return { allowed: true };
  }
}

describe('T015 global authentication and MVP authorization', () => {
  const originalEnv = process.env;
  const userId = '550e8400-e29b-41d4-a716-446655440010';
  const sessionId = '550e8400-e29b-41d4-a716-446655440011';
  const otherUserId = '550e8400-e29b-41d4-a716-446655440012';
  const teamA = '550e8400-e29b-41d4-a716-446655440020';
  const teamB = '550e8400-e29b-41d4-a716-446655440021';
  const projectA = '550e8400-e29b-41d4-a716-446655440030';
  const projectB = '550e8400-e29b-41d4-a716-446655440031';
  const unassignedProject = '550e8400-e29b-41d4-a716-446655440032';
  const storyA = '550e8400-e29b-41d4-a716-446655440040';
  const storyB = '550e8400-e29b-41d4-a716-446655440041';
  const ownTask = '550e8400-e29b-41d4-a716-446655440050';
  const otherTask = '550e8400-e29b-41d4-a716-446655440051';
  const availableTask = '550e8400-e29b-41d4-a716-446655440052';
  const sprintA = '550e8400-e29b-41d4-a716-446655440060';
  const sprintB = '550e8400-e29b-41d4-a716-446655440061';
  const absentId = '550e8400-e29b-41d4-a716-446655440099';
  const base = '/api/t015-test';
  let app: INestApplication;
  let scope: TeamScopeService;
  let token: string;
  let globalRole: string;
  let accountStatus: string;
  let leaderId: string | null;
  let isMember: boolean;

  const prisma = {
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
    $executeRaw: jest.fn<(...args: unknown[]) => Promise<number>>(),
    user: {
      findUnique: jest.fn(async () => ({ globalRole, status: accountStatus })),
    },
    team: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id !== teamA && where.id !== teamB) return null;
        return {
          id: where.id,
          leaderId: where.id === teamA ? leaderId : otherUserId,
          memberships: where.id === teamA && isMember ? [{ id: userId }] : [],
        };
      }),
    },
    project: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id === projectA) return { owningTeamId: teamA };
        if (where.id === projectB) return { owningTeamId: teamB };
        if (where.id === unassignedProject) {
            return { owningTeamId: null };
}
        return null;
      }),
    },
    issue: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const id = where.id;
        if (id === storyA || id === storyB) {
          return {
            type: 'STORY',
            assigneeId: null,
            status: 'TODO',
            archivedAt: null,
            project: { owningTeamId: id === storyA ? teamA : teamB },
          };
        }
        if ([ownTask, otherTask, availableTask].includes(id)) {
          return {
            type: 'TASK',
            assigneeId: id === ownTask ? userId : id === otherTask ? otherUserId : null,
            status: 'TODO',
            archivedAt: null,
            project: { owningTeamId: teamA },
          };
        }
        return null;
      }),
    },
    sprint: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id === sprintA || where.id === sprintB) {
          return {
            project: { owningTeamId: where.id === sprintA ? teamA : teamB },
          };
        }
        return null;
      }),
    },
  };
  const rateLimit = {
    reserveIp: jest.fn<(ip: string) => Promise<void>>(),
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
      controllers: [AuthorizationTestController],
    })
      .overrideProvider(PrismaService).useValue(prisma)
      .overrideProvider(AuthRateLimitService).useValue(rateLimit)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    scope = app.get(TeamScopeService);
    const issued = await new TokenService(new JwtService()).issueAccessToken(
      userId,
      sessionId,
      new Date(Date.now() + 60_000 * 60),
    );
    token = issued.accessToken;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    globalRole = 'STUDENT';
    accountStatus = 'ACTIVE';
    leaderId = otherUserId;
    isMember = true;
    prisma.$queryRaw.mockResolvedValue([{ id: sessionId }]);
    rateLimit.reserveIp.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  const bearer = () => `Bearer ${token}`;

  it('allows explicitly public routes', async () => {
    await request(app.getHttpServer()).get(`${base}/public`).expect(200);
  });

  it('rejects missing and invalid access tokens globally', async () => {
    await request(app.getHttpServer()).get(`${base}/private`).expect(401);
    await request(app.getHttpServer()).get(`${base}/private`)
      .set('Authorization', 'Bearer invalid').expect(401);
  });

  it('allows authenticated self-service routes', async () => {
    await request(app.getHttpServer()).get(`${base}/private`)
      .set('Authorization', bearer()).expect(200);
  });

  it('rejects a revoked or expired database session', async () => {
    prisma.$queryRaw.mockResolvedValue([]);
    await request(app.getHttpServer()).get(`${base}/private`)
      .set('Authorization', bearer()).expect(401);
  });

  it('denies a new route without an explicit authorization policy', async () => {
    await request(app.getHttpServer()).get(`${base}/unconfigured`)
      .set('Authorization', bearer()).expect(403);
  });

  it('uses the live account state rather than trusting a token role', async () => {
    const server = app.getHttpServer();
    await request(server).post(`${base}/projects`)
      .set('Authorization', bearer()).expect(403);
    globalRole = 'TEACHER';
    await request(server).post(`${base}/projects`)
      .set('Authorization', bearer()).expect(201);
    accountStatus = 'SUSPENDED';
    await request(server).post(`${base}/projects`)
      .set('Authorization', bearer()).expect(401);
  });

  it('protects the actual teacher account API', async () => {
    await request(app.getHttpServer()).get('/api/teacher/accounts').expect(401);
    await request(app.getHttpServer()).get('/api/teacher/accounts')
      .set('Authorization', bearer()).expect(403);
  });

  it('allows teachers to view any existing project and define its stories', async () => {
    globalRole = 'TEACHER';
    await request(app.getHttpServer()).get(`${base}/projects/${projectB}`)
      .set('Authorization', bearer()).expect(200);
    await request(app.getHttpServer()).post(`${base}/projects/${projectB}/stories`)
      .set('Authorization', bearer()).expect(201);
  });

  it('allows only teachers to read an unassigned project', async () => {
  const server = app.getHttpServer();

  // Student cannot access an unassigned project.
  await request(server)
    .get(`${base}/projects/${unassignedProject}`)
    .set('Authorization', bearer())
    .expect(404);

  // Team Leader cannot access it either.
  leaderId = userId;

  await request(server)
    .get(`${base}/projects/${unassignedProject}`)
    .set('Authorization', bearer())
    .expect(404);

  // Teacher can access an unassigned project.
  globalRole = 'TEACHER';

  await request(server)
    .get(`${base}/projects/${unassignedProject}`)
    .set('Authorization', bearer())
    .expect(200);
});

  it('restricts students to their persisted team and rejects missing IDs', async () => {
    const server = app.getHttpServer();
    await request(server).get(`${base}/projects/${projectA}`)
      .set('Authorization', bearer()).expect(200);
    for (const id of [projectB, absentId, 'not-a-uuid']) {
      await request(server).get(`${base}/projects/${id}`)
        .set('Authorization', bearer()).expect(404);
    }
  });

  it('does not let a student create stories or team tasks', async () => {
    await request(app.getHttpServer()).post(`${base}/projects/${projectA}/stories`)
      .set('Authorization', bearer()).expect(403);
    await request(app.getHttpServer()).post(`${base}/tasks`)
      .set('Authorization', bearer()).send({ storyId: storyA }).expect(403);
  });

  it('allows an appointed team leader to create tasks only from their own stories', async () => {
    leaderId = userId;
    const server = app.getHttpServer();
    await request(server).post(`${base}/tasks`)
      .set('Authorization', bearer()).send({ storyId: storyA }).expect(201);
    await request(server).post(`${base}/tasks`)
      .set('Authorization', bearer()).send({ storyId: storyB, teamId: teamA }).expect(404);
    await request(server).post(`${base}/tasks`)
      .set('Authorization', bearer()).send({ storyId: ownTask }).expect(404);
    await request(server).post(`${base}/tasks`)
      .set('Authorization', bearer()).send({ teamId: teamA }).expect(404);
  });

  it('revokes leader-level access when appointment or membership is removed', async () => {
    leaderId = userId;
    const server = app.getHttpServer();
    await request(server).post(`${base}/tasks/${otherTask}/manage`)
      .set('Authorization', bearer()).expect(200);
    leaderId = otherUserId;
    await request(server).post(`${base}/tasks/${otherTask}/manage`)
      .set('Authorization', bearer()).expect(403);
    leaderId = userId;
    isMember = false;
    await request(server).post(`${base}/tasks/${otherTask}/manage`)
      .set('Authorization', bearer()).expect(404);
  });

  it('allows students to read their own and available tasks, not another assignee task', async () => {
    const server = app.getHttpServer();
    for (const id of [ownTask, availableTask]) {
      await request(server).get(`${base}/tasks/${id}`)
        .set('Authorization', bearer()).expect(200);
    }
    await request(server).get(`${base}/tasks/${otherTask}`)
      .set('Authorization', bearer()).expect(403);
  });

  it('restricts student task claiming and progress to the appropriate assignee state', async () => {
    const server = app.getHttpServer();
    await request(server).post(`${base}/tasks/${availableTask}/claim`)
      .set('Authorization', bearer()).expect(200);
    await request(server).post(`${base}/tasks/${otherTask}/claim`)
      .set('Authorization', bearer()).expect(403);
    await request(server).post(`${base}/tasks/${ownTask}/progress`)
      .set('Authorization', bearer()).expect(200);
    await request(server).post(`${base}/tasks/${otherTask}/progress`)
      .set('Authorization', bearer()).expect(403);
    await request(server).post(`${base}/tasks/${availableTask}/progress`)
      .set('Authorization', bearer()).expect(403);
  });

  it('restricts sprint management to the appointed leader of the owning team', async () => {
    const server = app.getHttpServer();
    await request(server).post(`${base}/sprints/${sprintA}/manage`)
      .set('Authorization', bearer()).expect(403);
    leaderId = userId;
    await request(server).post(`${base}/sprints/${sprintA}/manage`)
      .set('Authorization', bearer()).expect(200);
    await request(server).post(`${base}/sprints/${sprintB}/manage`)
      .set('Authorization', bearer()).expect(404);
  });

  it('supplies a persisted membership filter for the project list service', async () => {
    expect(await scope.projectReadFilter(userId)).toEqual({
      owningTeam: { memberships: { some: { userId } } },
    });
    globalRole = 'TEACHER';
    expect(await scope.projectReadFilter(userId)).toEqual({});
  });

  it('filters task, story and sprint collection queries by persisted membership and leader', async () => {
    expect(await scope.taskReadFilter(userId)).toEqual({
      type: 'TASK',
      project: { owningTeam: { memberships: { some: { userId } } } },
      OR: [
        { project: { owningTeam: { leaderId: userId } } },
        { assigneeId: userId },
        { assigneeId: null, archivedAt: null, status: 'TODO' },
      ],
    });
    const leadershipFilter = {
      project: { owningTeam: { leaderId: userId, memberships: { some: { userId } } } },
    };
    expect(await scope.storyReadFilter(userId)).toEqual({
      type: 'STORY', ...leadershipFilter,
    });
    expect(await scope.sprintReadFilter(userId)).toEqual(leadershipFilter);
    globalRole = 'TEACHER';
    expect(await scope.taskReadFilter(userId)).toEqual({ type: 'TASK' });
    expect(await scope.storyReadFilter(userId)).toEqual({ type: 'STORY' });
    expect(await scope.sprintReadFilter(userId)).toEqual({});
  });

  it('preserves IP limiting on authentication endpoints before JWT verification', async () => {
    await request(app.getHttpServer()).post('/api/auth/logout-all')
      .send({}).expect(401);
    expect(rateLimit.reserveIp).toHaveBeenCalledTimes(1);
  });

  it('rejects a protected route when the login feature is disabled', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot({ NODE_ENV: 'test', LOGIN_ENABLED: 'false' })],
      controllers: [AuthorizationTestController],
    }).overrideProvider(PrismaService).useValue(prisma).compile();
    const disabledApp = moduleRef.createNestApplication();
    disabledApp.setGlobalPrefix('api');
    try {
      await disabledApp.init();
      await request(disabledApp.getHttpServer()).get(`${base}/private`)
        .set('Authorization', bearer()).expect(401);
      await request(disabledApp.getHttpServer()).get(`${base}/public`).expect(200);
    } finally {
      await disabledApp.close();
    }
  });
});
