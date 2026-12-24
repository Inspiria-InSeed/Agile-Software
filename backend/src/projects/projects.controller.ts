import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { AssignTeamDto } from './dto/assign-team.dto';
import { CreateTeamDto } from '../teams/dto/create-team.dto';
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

  // The guard verifies the persisted owning team before retrieval.
  @Get(':id')
  @RequirePermission('project:read', { param: 'id' })
  @ApiOperation({ summary: 'Get an accessible project by ID' })
  @ApiOkResponse({ description: 'Project details and assigned team' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 404, description: 'Project not found or inaccessible' })
  getProjectDetails(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.projectsService.getProjectDetails(request.user.userId, id);
  }

  @Patch(':id/team')
  @RequirePermission('project:assign-team', { param: 'id' })
  @ApiOperation({ summary: 'Assign an existing free team to an unassigned project' })
  @ApiBody({ type: AssignTeamDto })
  @ApiOkResponse({ description: 'Project with its assigned team' })
  @ApiResponse({ status: 403, description: 'Only teachers can assign teams' })
  @ApiResponse({ status: 404, description: 'Project or team not found' })
  @ApiResponse({ status: 409, description: 'Project or team is not available for assignment' })
  assignTeam(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignTeamDto,
  ) {
    return this.projectsService.assignTeam(request.user.userId, id, dto);
  }

  @Post(':id/team')
  @RequirePermission('project:assign-team', { param: 'id' })
  @ApiOperation({ summary: 'Create a team with selected students and assign it atomically' })
  @ApiBody({ type: CreateTeamDto })
  @ApiCreatedResponse({ description: 'Team created and assigned to project' })
  @ApiResponse({ status: 400, description: 'Invalid team details or students' })
  @ApiResponse({ status: 403, description: 'Only teachers can assign teams' })
  @ApiResponse({ status: 404, description: 'Project not found or inaccessible' })
  @ApiResponse({ status: 409, description: 'Project is not available for assignment or a selected student already belongs to a team' })
  createAndAssignTeam(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateTeamDto,
  ) {
    return this.projectsService.createAndAssignTeam(request.user.userId, id, dto);
  }
}
