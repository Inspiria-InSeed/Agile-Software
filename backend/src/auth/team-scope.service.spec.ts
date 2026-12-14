import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TeamScopeService } from './team-scope.service';

const TEAM_A = '550e8400-e29b-41d4-a716-446655440010';
const TEAM_B = '550e8400-e29b-41d4-a716-446655440011';
const STUDENT_ID = '550e8400-e29b-41d4-a716-446655440030';
const LEADER_ID = '550e8400-e29b-41d4-a716-446655440031';

describe('TeamScopeService', () => {
  const prisma = {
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
  let service: TeamScopeService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new TeamScopeService(
      prisma as unknown as PrismaService,
    );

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
  });

  it('allows a team member to read their project', async () => {
    prisma.project.findUnique.mockResolvedValue({
      owningTeamId: TEAM_A,
    });

    await expect(
      service.assertResourceAccess({
        userId: STUDENT_ID,
        globalRole: 'STUDENT',
        resource: 'project',
        resourceId: 'project-in-team-a',
        action: 'project:read',
      }),
    ).resolves.toBeUndefined();
  });

  it('denies access when a resource ID belongs to another team', async () => {
    prisma.project.findUnique.mockResolvedValue({
      owningTeamId: TEAM_B,
    });

    await expect(
      service.assertResourceAccess({
        userId: STUDENT_ID,
        globalRole: 'STUDENT',
        resource: 'project',
        resourceId: 'project-in-team-b',
        action: 'project:read',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.team.findUnique)
      .toHaveBeenCalledWith({
        where: { id: TEAM_B },
        select: { id: true, leaderId: true },
      });
  });

  it('allows team Leaders to write team resources using their membership role', async () => {
    prisma.issue.findUnique.mockResolvedValue({
      project: { owningTeamId: TEAM_A },
    });

    await expect(
      service.assertResourceAccess({
        userId: LEADER_ID,
        globalRole: 'STUDENT',
        resource: 'issue',
        resourceId: 'issue-in-team-a',
        action: 'issue:write',
      }),
    ).resolves.toBeUndefined();
  });

  it('denies a non-Leader write even when they are a team member', async () => {
    prisma.project.findUnique.mockResolvedValue({
      owningTeamId: TEAM_A,
    });

    await expect(
      service.assertResourceAccess({
        userId: STUDENT_ID,
        globalRole: 'STUDENT',
        resource: 'project',
        resourceId: 'project-in-team-a',
        action: 'project:write',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('resolves Sprint scope through its persisted Project', async () => {
    prisma.sprint.findUnique.mockResolvedValue({
      project: { owningTeamId: TEAM_A },
    });

    await expect(
      service.assertResourceAccess({
        userId: STUDENT_ID,
        globalRole: 'STUDENT',
        resource: 'sprint',
        resourceId: 'sprint-in-team-a',
        action: 'sprint:read',
      }),
    ).resolves.toBeUndefined();

    expect(prisma.sprint.findUnique)
      .toHaveBeenCalledWith({
        where: { id: 'sprint-in-team-a' },
        select: {
          project: {
            select: { owningTeamId: true },
          },
        },
      });
  });

  it('returns 404 for a missing resource and can hide a cross-team record', async () => {
    prisma.project.findUnique.mockResolvedValue(null);

    await expect(
      service.assertResourceAccess({
        userId: STUDENT_ID,
        globalRole: 'STUDENT',
        resource: 'project',
        resourceId: 'missing-project',
        action: 'project:read',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    prisma.project.findUnique.mockResolvedValue({
      owningTeamId: TEAM_B,
    });

    await expect(
      service.assertResourceAccess({
        userId: STUDENT_ID,
        globalRole: 'STUDENT',
        resource: 'project',
        resourceId: 'project-in-team-b',
        action: 'project:read',
        notFoundIfMissing: true,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
