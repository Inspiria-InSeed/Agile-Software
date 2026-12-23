import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TeamScopeService } from '../auth/team-scope.service';

import { CreateProjectDto } from './dto/create-project.dto';
import { ListProjectsQueryDto } from './dto/list-projects-query.dto';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teamScope: TeamScopeService,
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
}