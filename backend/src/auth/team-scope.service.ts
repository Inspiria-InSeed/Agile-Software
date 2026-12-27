import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { getPermission } from './permissions';
import type { AppRole, PermissionAction, ResourceType } from './permissions';

interface ResourceRecord {
  teamId: string | null;
  assigneeId?: string | null;
  available?: boolean;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TeamScopeService {
  constructor(private readonly prisma: PrismaService) {}

  private async getGlobalRole(userId: string): Promise<'TEACHER' | 'STUDENT'> {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { globalRole: true, status: true },
    });
    if (!account || account.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }
    if (account.globalRole !== 'TEACHER' && account.globalRole !== 'STUDENT') {
      throw new ForbiddenException('Unsupported account role');
    }
    return account.globalRole;
  }

  async assertPermission(
    userId: string,
    action: PermissionAction,
    resourceId?: string,
  ): Promise<void> {
    const rule = getPermission(action);
    if (!rule) {
      throw new ForbiddenException('Unknown permission');
    }
    const globalRole = await this.getGlobalRole(userId);

    // A global permission never grants a team leadership role.
    if (!rule.resource) {
      if (resourceId !== undefined || !rule.roles.includes(globalRole)) {
        throw new ForbiddenException('Insufficient permissions');
      }
      return;
    }

    if (typeof resourceId !== 'string' || !UUID_PATTERN.test(resourceId)) {
      throw new NotFoundException('Resource not found');
    }

    // Resolve the real owner from the database; never trust a body.teamId
    // when authorizing a project, story, task or sprint.
    const resource = await this.resolveResource(rule.resource, resourceId);
    let role: AppRole = globalRole;

    if (globalRole !== 'TEACHER') {
  // Only teachers can access unassigned projects.
  if (resource.teamId === null) {
    throw new NotFoundException('Resource not found');
  }

  const team = await this.prisma.team.findUnique({
        where: { id: resource.teamId },
        select: {
          leaderId: true,
          memberships: { where: { userId }, select: { id: true } },
        },
      });

      if (!team || team.memberships.length === 0) {
        // Hide the existence of another team's resources.
        throw new NotFoundException('Resource not found');
      }

      // The appointed leader is the authoritative source. A stale
      // membership role alone cannot give a former leader permission.
      role = team.leaderId === userId ? 'LEADER' : 'STUDENT';
    }

    if (!rule.roles.includes(role)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    // Leaders may claim/update their own tasks as team members too.
    // Leadership-only management uses separate actions.
    if (role !== 'TEACHER' && rule.studentTaskAccess) {
      const ownsTask = resource.assigneeId === userId;
      const available = resource.available === true;
      switch (rule.studentTaskAccess) {
        case 'OWN_OR_AVAILABLE':
          if (role === 'LEADER' || ownsTask || available) return;
          break;
        case 'OWN':
          if (ownsTask) return;
          break;
        case 'AVAILABLE':
          if (available) return;
          break;
      }
      throw new ForbiddenException('Task is not available to this user');
    }
  }

  // Teachers see all teams; other active accounts see only their memberships.
  async teamReadFilter(userId: string): Promise<Prisma.TeamWhereInput> {
    const role = await this.getGlobalRole(userId);
    if (role === 'TEACHER') return {};
    return { memberships: { some: { userId } } };
  }

  /**
   * Project-list services MUST apply this database filter to the query
   * and its count. A list permission alone does not grant record access.
   */
  async projectReadFilter(userId: string): Promise<Prisma.ProjectWhereInput> {
    const role = await this.getGlobalRole(userId);
    if (role === 'TEACHER') return {};
    return { owningTeam: { memberships: { some: { userId } } } };
  }

  // Overview contains team-wide progress, so regular members cannot read it.
  async supervisorProjectReadFilter(userId: string): Promise<Prisma.ProjectWhereInput> {
    const role = await this.getGlobalRole(userId);
    if (role === 'TEACHER') return {};
    return { owningTeam: { leaderId: userId, memberships: { some: { userId } } } };
  }

  /** Apply alongside the project ID and any user-selected filters. */
  async taskReadFilter(userId: string): Promise<Prisma.IssueWhereInput> {
    const role = await this.getGlobalRole(userId);
    if (role === 'TEACHER') return { type: 'TASK' };

    return {
      type: 'TASK',
      project: { owningTeam: { memberships: { some: { userId } } } },
      OR: [
        { project: { owningTeam: { leaderId: userId } } },
        { assigneeId: userId },
        { assigneeId: null, archivedAt: null, status: 'TODO' },
      ],
    };
  }

  async storyReadFilter(userId: string): Promise<Prisma.IssueWhereInput> {
    const role = await this.getGlobalRole(userId);
    if (role === 'TEACHER') return { type: 'STORY' };
    return {
      type: 'STORY',
      project: {
        owningTeam: { leaderId: userId, memberships: { some: { userId } } },
      },
    };
  }

  async sprintReadFilter(userId: string): Promise<Prisma.SprintWhereInput> {
    const role = await this.getGlobalRole(userId);
    if (role === 'TEACHER') return {};
    return {
      project: {
        owningTeam: { leaderId: userId, memberships: { some: { userId } } },
      },
    };
  }

  private async resolveResource(
    type: ResourceType,
    id: string,
  ): Promise<ResourceRecord> {
    switch (type) {
      case 'team': {
        const team = await this.prisma.team.findUnique({
          where: { id },
          select: { id: true },
        });
        if (team) return { teamId: team.id };
        break;
      }
      case 'project': {
        const project = await this.prisma.project.findUnique({
          where: { id },
          select: { owningTeamId: true },
        });
        if (project) return { teamId: project.owningTeamId };
        break;
      }
      case 'sprint': {
        const sprint = await this.prisma.sprint.findUnique({
          where: { id },
          select: { project: { select: { owningTeamId: true } } },
        });
        if (sprint) return { teamId: sprint.project.owningTeamId };
        break;
      }
      case 'story':
      case 'task': {
        const issue = await this.prisma.issue.findUnique({
          where: { id },
          select: {
            type: true,
            assigneeId: true,
            status: true,
            archivedAt: true,
            project: { select: { owningTeamId: true } },
          },
        });
        if (issue && issue.type === type.toUpperCase()) {
          return {
            teamId: issue.project.owningTeamId,
            assigneeId: issue.assigneeId,
            available: issue.assigneeId === null &&
              issue.archivedAt === null && issue.status === 'TODO',
          };
        }
        break;
      }
    }

    throw new NotFoundException('Resource not found');
  }
}
