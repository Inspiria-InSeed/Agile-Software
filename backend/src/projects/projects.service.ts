import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TeamScopeService } from '../auth/team-scope.service';

import { CreateProjectDto } from './dto/create-project.dto';
import { ListProjectsQueryDto } from './dto/list-projects-query.dto';
import { AssignTeamDto } from './dto/assign-team.dto';
import { CreateTeamDto } from '../teams/dto/create-team.dto';
import { TeamsService } from '../teams/teams.service';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teamScope: TeamScopeService,
    private readonly teamsService: TeamsService,
  ) {}

  // Create a new project without assigning a team.
  async createProject(
    actorId: string,
    dto: CreateProjectDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          title: dto.title,
          key: dto.key,
          description: dto.description?.trim() || null,
          type: dto.type ?? 'SCRUM',
          owningTeamId: null,
        },
      }).catch((error: unknown) => {

        // Prevent duplicate project keys.
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw new ConflictException(
            'A project with this key already exists',
          );
        }

        throw error;
      });

      // Record which teacher created the project.
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'PROJECT_CREATED',
          targetType: 'PROJECT',
          targetId: project.id,
          metadata: {
            key: project.key,
            title: project.title,
            type: project.type,
          },
        },
      });

      return project;
    }, {
      isolationLevel: 'ReadCommitted',
      maxWait: 10000,
      timeout: 10000,
    });
  }

  // List and search projects accessible to the authenticated user.
  async listProjects(
    userId: string,
    query: ListProjectsQueryDto,
  ) {

    // Calculate pagination values.
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    // Prevent unsupported database offsets.
    if (!Number.isSafeInteger(skip) || skip > 2147483647) {
      throw new BadRequestException('Page number is too large');
    }

    // Determine which projects the user can access.
    const visibility =
      await this.teamScope.projectReadFilter(userId);

    // Apply search without bypassing team permissions.
    const where: Prisma.ProjectWhereInput = query.search
      ? {
          AND: [
            visibility,
            {
              OR: [
                {
                  title: {
                    contains: query.search,
                    mode: 'insensitive',
                  },
                },
                {
                  key: {
                    contains: query.search,
                    mode: 'insensitive',
                  },
                },
              ],
            },
          ],
        }
      : visibility;

    // Retrieve accessible projects and the filtered total count.
    const [items, total] = await this.prisma.$transaction([
      this.prisma.project.findMany({
        where,
        include: {
          owningTeam: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: [
          { createdAt: 'desc' },
          { id: 'asc' },
        ],
        skip,
        take: limit,
      }),

      this.prisma.project.count({ where }),
    ], {
      isolationLevel: 'RepeatableRead',
    });

    // Return projects together with pagination information.
    return {
      items,
      total,
      page,
      limit,
    };
  }
  // Read one project using the same record-level scope as the list.
  async getProjectDetails(userId: string, projectId: string) {
    const visibility = await this.teamScope.projectReadFilter(userId);
    const project = await this.prisma.project.findFirst({
      where: { AND: [{ id: projectId }, visibility] },
      include: { owningTeam: { select: { id: true, name: true } } },
    });

    if (!project) {
      throw new NotFoundException('Resource not found');
    }

    return project;
  }

  // Assign an existing free team. Lock both records and retain the database's
  // unique index as a final safeguard against competing writes.
  async assignTeam(actorId: string, projectId: string, dto: AssignTeamDto) {
    return this.prisma.$transaction(async (tx) => {
      const project = await this.lockUnassignedProject(tx, projectId);
      const teams = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM teams WHERE id = ${dto.teamId}::uuid FOR UPDATE
      `;
      const team = teams[0];
      if (!team) throw new NotFoundException('Team not found');

      const occupied = await tx.project.findFirst({
        where: { owningTeamId: team.id, archivedAt: null },
        select: { id: true },
      });
      if (occupied) throw new ConflictException('Team already has an active project');

      return this.applyTeamAssignment(tx, actorId, project.id, team.id);
    }, { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 });
  }

  // The Create & assign UI action is atomic: no orphan team remains if
  // student validation, assignment or auditing fails.
  async createAndAssignTeam(actorId: string, projectId: string, dto: CreateTeamDto) {
    return this.prisma.$transaction(async (tx) => {
      const project = await this.lockUnassignedProject(tx, projectId);
      const team = await this.teamsService.createTeamInTransaction(tx, actorId, dto);
      return this.applyTeamAssignment(tx, actorId, project.id, team.id);
    }, { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 });
  }

  private async lockUnassignedProject(tx: Prisma.TransactionClient, projectId: string) {
    const projects = await tx.$queryRaw<{
      id: string;
      owningTeamId: string | null;
      archivedAt: Date | null;
    }[]>`
      SELECT id, owning_team_id AS "owningTeamId", archived_at AS "archivedAt"
      FROM projects WHERE id = ${projectId}::uuid FOR UPDATE
    `;
    const project = projects[0];
    if (!project) throw new NotFoundException('Resource not found');
    if (project.archivedAt !== null) {
      throw new ConflictException('Archived projects cannot be assigned a team');
    }
    if (project.owningTeamId !== null) {
      throw new ConflictException('Project already has an assigned team');
    }
    return project;
  }

  private async applyTeamAssignment(
    tx: Prisma.TransactionClient,
    actorId: string,
    projectId: string,
    teamId: string,
  ) {
    const project = await tx.project.update({
      where: { id: projectId },
      data: { owningTeamId: teamId },
      include: { owningTeam: { select: { id: true, name: true } } },
    }).catch((error: unknown) => {
      // The partial unique index uq_projects_active_team also rejects
      // competing assignments performed outside this service.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Team already has an active project');
      }
      throw error;
    });

    await tx.auditLog.create({
      data: {
        actorId, action: 'PROJECT_TEAM_ASSIGNED', targetType: 'PROJECT',
        targetId: project.id, metadata: { teamId },
      },
    });
    return project;
  }
}
