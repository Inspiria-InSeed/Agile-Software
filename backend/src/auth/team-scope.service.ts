import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PERMISSION_MATRIX } from './permissions';
import type {
  PermissionAction,
} from './permissions';
import type {
  ScopedResourceType,
} from './require-permission.decorator';

@Injectable()
export class TeamScopeService {
  constructor(private readonly prisma: PrismaService) {}

  async assertResourceAccess(params: {
    userId: string;
    globalRole?: string;
    resource: ScopedResourceType;
    resourceId: string;
    action: PermissionAction;
    notFoundIfMissing?: boolean;
  }): Promise<void> {
    const {
      resource,
      resourceId,
      notFoundIfMissing,
      ...access
    } = params;
    let teamId: string | undefined;

    switch (resource) {
      case 'team': {
        teamId = resourceId;
        break;
      }
      case 'project': {
        const project = await this.prisma.project.findUnique({
          where: { id: resourceId },
          select: { owningTeamId: true },
        });
        teamId = project?.owningTeamId;
        break;
      }
      case 'sprint': {
        const sprint = await this.prisma.sprint.findUnique({
          where: { id: resourceId },
          select: {
            project: {
              select: { owningTeamId: true },
            },
          },
        });
        teamId = sprint?.project.owningTeamId;
        break;
      }
      case 'issue': {
        const issue = await this.prisma.issue.findUnique({
          where: { id: resourceId },
          select: {
            project: {
              select: { owningTeamId: true },
            },
          },
        });
        teamId = issue?.project.owningTeamId;
        break;
      }
    }

    if (!teamId) {
      throw new NotFoundException('Resource not found');
    }

    await this.assertTeamAccess({
      ...access,
      teamId,
      notFoundIfMissing,
    });
  }

  async assertTeamAccess(params: {
    userId: string;
    globalRole?: string;
    teamId: string;
    action: PermissionAction;
    notFoundIfMissing?: boolean;
  }): Promise<void> {
    const {
      userId,
      globalRole,
      teamId,
      action,
      notFoundIfMissing = false,
    } = params;

    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, leaderId: true },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    if (globalRole?.toUpperCase() === 'TEACHER') {
      return;
    }

    const membership = await this.prisma.teamMembership.findUnique({
      where: {
        teamId_userId: { teamId, userId },
      },
      select: { role: true },
    });

    const isLeader =
      team.leaderId === userId || membership?.role?.toUpperCase() === 'LEADER';
    const isMember = Boolean(membership) || isLeader;

    const { roles, scope } = PERMISSION_MATRIX[action];
    const role = globalRole?.toUpperCase();
    const hasRole = roles.some(
      (allowedRole) => allowedRole === role,
    );
    const hasAccess =
      (scope === 'TEAM_LEADER' ? isLeader : isMember) &&
      (hasRole || isLeader);

    if (!hasAccess) {
      if (notFoundIfMissing) {
        throw new NotFoundException('Resource not found');
      }
      throw new ForbiddenException('Access outside your team scope is denied');
    }
  }
}
