import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { VerifiedAccessIdentity } from '../auth/access-token-verification.service';
import { RequirePermission } from '../auth/require-permission.decorator';
import {
  AssignTaskDto,
  CreateStoryDto,
  CreateTaskDto,
  ListTasksDto,
  SearchContentDto,
  UpdateTaskPriorityDto,
  UpdateTaskStatusDto,
} from './dto/project-content.dto';
import { IssuesService } from './issues.service';

type AuthenticatedRequest = Request & { user: VerifiedAccessIdentity };

@ApiTags('Project stories and tasks')
@ApiBearerAuth('access-token')
@Controller('projects/:projectId')
export class IssuesController {
  constructor(private readonly issues: IssuesService) {}

  @Post('stories')
  @RequirePermission('story:create', { param: 'projectId' })
  @ApiOperation({ summary: 'Create a user story as a teacher' })
  createStory(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateStoryDto,
  ) {
    return this.issues.createStory(req.user.userId, projectId, dto);
  }

  @Get('stories')
  @RequirePermission('story:list', { param: 'projectId' })
  @ApiOperation({ summary: 'List and search user stories' })
  listStories(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Query() query: SearchContentDto,
  ) {
    return this.issues.listStories(req.user.userId, projectId, query);
  }

  @Get('stories/:storyId')
  @RequirePermission('story:read', { param: 'storyId' })
  @ApiOperation({ summary: 'Read a complete user story' })
  getStory(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('storyId', new ParseUUIDPipe()) storyId: string,
  ) {
    return this.issues.getStory(req.user.userId, projectId, storyId);
  }

  @Get('tasks')
  @RequirePermission('task:list', { param: 'projectId' })
  @ApiOperation({
    summary: 'List accessible project tasks without editing them',
  })
  listTasks(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Query() query: ListTasksDto,
  ) {
    return this.issues.listTasks(req.user.userId, projectId, query);
  }

  @Get('tasks/:taskId')
  @RequirePermission('task:read', { param: 'taskId' })
  @ApiOperation({ summary: 'View an accessible task' })
  getTask(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ) {
    return this.issues.getTask(req.user.userId, projectId, taskId);
  }
  
  @Post('stories/:storyId/tasks')
  @RequirePermission('task:create', { param: 'storyId' })
  @ApiOperation({ summary: 'Create a task under a user story (Team Leader)' })
  createTask(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('storyId', new ParseUUIDPipe()) storyId: string,
    @Body() dto: CreateTaskDto,
  ) {
    return this.issues.createTask(req.user.userId, projectId, storyId, dto);
  }

  @Patch('tasks/:taskId/assignee')
  @RequirePermission('task:assign', { param: 'taskId' })
  @ApiOperation({ summary: 'Assign or reassign a task to an active project team member' })
  assignTask(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: AssignTaskDto,
  ) {
    return this.issues.assignTask(req.user.userId, projectId, taskId, dto);
  }

  @Patch('tasks/:taskId/priority')
  @RequirePermission('task:manage', { param: 'taskId' })
  @ApiOperation({ summary: 'Update a task priority as the project team leader' })
  updateTaskPriority(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: UpdateTaskPriorityDto,
  ) {
    return this.issues.updateTaskPriority(req.user.userId, projectId, taskId, dto);
  }

  @Patch('tasks/:taskId/status')
  @RequirePermission('task:update-progress', { param: 'taskId' })
  @ApiOperation({
    summary: 'Update progress on a task assigned to you (student or Team Leader)',
  })
  updateTaskStatus(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: UpdateTaskStatusDto,
  ) {
    return this.issues.updateTaskStatus(req.user.userId, projectId, taskId, dto);
  }
  
  @Post('tasks/:taskId/claim')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('task:claim', { param: 'taskId' })
  @ApiOperation({
    summary: 'Claim an available task (Team Leader or student in the team)',
  })
  claimTask(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ) {
    return this.issues.claimTask(req.user.userId, projectId, taskId);
  }
}
