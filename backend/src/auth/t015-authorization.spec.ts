import {
  Body,
  Controller,
  Get,
  INestApplication,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { AuthModule } from './auth.module';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from './require-permission.decorator';
import { TeamScopeService } from './team-scope.service';
import { TokenService } from './token.service';

const TEAM_A = '550e8400-e29b-41d4-a716-446655440010';
const TEAM_B = '550e8400-e29b-41d4-a716-446655440011';
const PROJECT_A = '550e8400-e29b-41d4-a716-446655440020';
const PROJECT_B = '550e8400-e29b-41d4-a716-446655440021';
const STUDENT_ID = '550e8400-e29b-41d4-a716-446655440030';
const LEADER_ID = '550e8400-e29b-41d4-a716-446655440031';

@Controller('t015')
class T015AuthorizationProbeController {
  constructor(
    private readonly teamScope: TeamScopeService,
  ) {}

  @Get('public')
  @Public()
  publicRoute() {
    return { ok: true };
  }

  @Get('private')
  privateRoute() {
    return { ok: true };
  }

  @Get('projects/:projectId')
  @RequirePermission('project:read', {
    type: 'project',
    idParam: 'projectId',
  })
  async readProject(
    @Param('projectId') projectId: string,
    @Query('teamId') _untrustedTeamId: string | undefined,
  ) {
    return { projectId };
  }

  @Get('hidden-projects/:projectId')
  @RequirePermission('project:read', {
    type: 'project',
    idParam: 'projectId',
    notFoundIfMissing: true,
  })
  async readHiddenProject(
    @Param('projectId') projectId: string,
  ) {
    return { projectId };
  }

  @Patch('projects/:projectId')
  @RequirePermission('project:write', {
    type: 'project',
    idParam: 'projectId',
  })
  async updateProject(
    @Param('projectId') projectId: string,
    @Body() _body: { teamId?: string },
  ) {
    return { projectId };
  }

  @Post('projects')
  @RequirePermission('project:write', {
    type: 'project',
    idBody: 'projectId',
  })
  async updateProjectFromBody(
    @Body() body: { projectId: string; teamId?: string },
  ) {
    return { projectId: body.projectId };
  }
}

@Module({
  imports: [
    AppModule.forRoot({
      NODE_ENV: 'test',
      LOGIN_ENABLED: 'false',
      REGISTRATION_ENABLED: 'false',
    }),
    AuthModule,
  ],
  controllers: [T015AuthorizationProbeController],
})
class T015AuthorizationTestModule {}

describe('T015 global and scoped authorization', () => {
  const originalEnv = process.env;
  const prisma = {
    $queryRaw: jest.fn(),
    team: {
      findUnique: jest.fn(),
    },
    teamMembership: {
      findUnique: jest.fn(),
    },
    project: {
      findUnique: jest.fn(),
    },
    sprint: {
      findUnique: jest.fn(),
    },
    issue: {
      findUnique: jest.fn(),
    },
  };
  let app: INestApplication;
  let tokenService: TokenService;

  async function tokenFor(
    userId: string,
    role: string,
  ): Promise<string> {
    prisma.$queryRaw.mockResolvedValue([
      {
        id: userId,
        email: `${role.toLowerCase()}@example.test`,
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      },
    ]);

    return (
      await tokenService.issueAccessToken(
        userId,
        `550e8400-e29b-41d4-a716-${role === 'LEADER'
          ? '446655440041'
          : '446655440042'}`,
        new Date(Date.now() + 60_000),
      )
    ).accessToken;
  }

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      JWT_SECRET: 'ab'.repeat(32),
      JWT_EXPIRES_IN: '15m',
    };

    const moduleRef = await Test.createTestingModule({
      imports: [T015AuthorizationTestModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    tokenService = new TokenService(new JwtService());
  });

  beforeEach(() => {
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.team.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === TEAM_A || where.id === TEAM_B
            ? {
                id: where.id,
                leaderId:
                  where.id === TEAM_A ? LEADER_ID : null,
              }
            : null,
        ),
    );
    prisma.teamMembership.findUnique.mockImplementation(
      ({
        where,
      }: {
        where: {
          teamId_userId: {
            teamId: string;
            userId: string;
          };
        };
      }) => {
        const { teamId, userId } = where.teamId_userId;

        if (teamId === TEAM_A && userId === STUDENT_ID) {
          return Promise.resolve({ role: 'MEMBER' });
        }

        if (teamId === TEAM_A && userId === LEADER_ID) {
          return Promise.resolve({ role: 'LEADER' });
        }

        return Promise.resolve(null);
      },
    );
    prisma.project.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === PROJECT_A
            ? { owningTeamId: TEAM_A }
            : where.id === PROJECT_B
              ? { owningTeamId: TEAM_B }
              : null,
        ),
    );
    prisma.sprint.findUnique.mockResolvedValue(null);
    prisma.issue.findUnique.mockResolvedValue(null);
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  it('allows @Public routes and rejects unauthenticated protected routes', async () => {
    await request(app.getHttpServer())
      .get('/api/t015/public')
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/t015/private')
      .expect(401);
  });

  it.each([
    ['Student', STUDENT_ID],
    ['Leader', LEADER_ID],
  ])('returns 403 when a %s attempts a teacher-only route', async (
    _roleName,
    userId,
  ) => {
    const token = await tokenFor(userId, _roleName.toUpperCase());

    await request(app.getHttpServer())
      .get('/api/teacher/accounts')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('denies a Student who swaps a project ID for another team project', async () => {
    const token = await tokenFor(STUDENT_ID, 'STUDENT');

    await request(app.getHttpServer())
      .get(`/api/t015/projects/${PROJECT_B}`)
      .query({ teamId: TEAM_A })
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('can hide another team project with a safe 404', async () => {
    const token = await tokenFor(STUDENT_ID, 'STUDENT');

    await request(app.getHttpServer())
      .get(`/api/t015/hidden-projects/${PROJECT_B}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('denies a Leader who swaps a project ID while claiming their own team in the body', async () => {
    const token = await tokenFor(LEADER_ID, 'LEADER');

    await request(app.getHttpServer())
      .patch(`/api/t015/projects/${PROJECT_B}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ teamId: TEAM_A })
      .expect(403);
  });

  it('derives scope from a body project ID, not a caller-supplied team ID', async () => {
    const token = await tokenFor(LEADER_ID, 'LEADER');

    await request(app.getHttpServer())
      .post('/api/t015/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ projectId: PROJECT_B, teamId: TEAM_A })
      .expect(403);
  });

  it('allows a team Leader to modify a project in their own team', async () => {
    const token = await tokenFor(LEADER_ID, 'LEADER');

    await request(app.getHttpServer())
      .patch(`/api/t015/projects/${PROJECT_A}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ teamId: TEAM_B })
      .expect(200)
      .expect({ projectId: PROJECT_A });
  });

  it('prevents a Student from modifying a team project', async () => {
    const token = await tokenFor(STUDENT_ID, 'STUDENT');

    await request(app.getHttpServer())
      .patch(`/api/t015/projects/${PROJECT_A}`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(403);
  });
});
