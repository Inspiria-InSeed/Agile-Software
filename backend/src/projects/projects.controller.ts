import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import type { Request } from 'express';

import { RequirePermission } from '../auth/require-permission.decorator';
import type { VerifiedAccessIdentity } from '../auth/access-token-verification.service';

import { CreateProjectDto } from './dto/create-project.dto';
import { ListProjectsQueryDto } from './dto/list-projects-query.dto';
import { ProjectsService } from './projects.service';

type AuthenticatedRequest = Request & {
  user: VerifiedAccessIdentity;
};

@ApiTags('Projects')
@ApiBearerAuth('access-token')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
@RequirePermission('project:list')
@ApiOperation({
  summary: 'List and search accessible projects',
})
@ApiOkResponse({
  description: 'Paginated project list and total count',
})
@ApiResponse({
  status: 400,
  description: 'Invalid query parameters',
})
@ApiResponse({
  status: 401,
  description: 'Authentication required',
})
listProjects(
  @Req() request: AuthenticatedRequest,
  @Query() query: ListProjectsQueryDto,
) {
  return this.projectsService.listProjects(
    request.user.userId,
    query,
  );
}

  @Post()
  @RequirePermission('project:create')
  @ApiOperation({
    summary: 'Create an unassigned project',
  })
  @ApiBody({ type: CreateProjectDto })
  @ApiCreatedResponse({
    description: 'Project created successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid project details',
  })
  @ApiResponse({
    status: 401,
    description: 'Authentication required',
  })
  @ApiResponse({
    status: 403,
    description: 'Only teachers can create projects',
  })
  @ApiResponse({
    status: 409,
    description: 'Project key already exists',
  })
  createProject(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.createProject(
      request.user.userId,
      dto,
    );
  }
}