import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { VerifiedAccessIdentity } from '../auth/access-token-verification.service';
import { RequirePermission } from '../auth/require-permission.decorator';
import {
  AddSprintTasksDto,
  MoveSprintTaskDto,
  CreateSprintDto,
  CompleteSprintDto,
  UpdateSprintDto,
} from './dto/sprint.dto';
import { SprintsService } from './sprints.service';

type AuthenticatedRequest = Request & { user: VerifiedAccessIdentity };

@ApiTags('Project sprints')
@ApiBearerAuth('access-token')
@Controller('projects/:projectId/sprints')
export class SprintsController {
  constructor(private readonly sprints: SprintsService) {}

  @Post()
  @RequirePermission('sprint:create', { param: 'projectId' })
  @ApiOperation({ summary: 'Create a planned sprint (Team Leader)' })
  create(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateSprintDto,
  ) {
    return this.sprints.createSprint(req.user.userId, projectId, dto);
  }

  @Get()
  @RequirePermission('sprint:list', { param: 'projectId' })
  @ApiOperation({ summary: 'List project sprints with progress' })
  list(@Param('projectId', new ParseUUIDPipe()) projectId: string) {
    return this.sprints.listSprints(projectId);
  }

  @Get(':sprintId')
  @RequirePermission('sprint:read', { param: 'sprintId' })
  @ApiOperation({ summary: 'View a sprint with its tasks and progress' })
  get(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
  ) {
    return this.sprints.getSprint(projectId, sprintId);
  }

  @Patch(':sprintId')
  @RequirePermission('sprint:manage', { param: 'sprintId' })
  @ApiOperation({ summary: 'Update sprint name, goal, dates or tasks (Team Leader)' })
  update(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
    @Body() dto: UpdateSprintDto,
  ) {
    return this.sprints.updateSprint(req.user.userId, projectId, sprintId, dto);
  }

  @Post(':sprintId/tasks')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('sprint:manage', { param: 'sprintId' })
  @ApiOperation({ summary: 'Add project tasks to a sprint (Team Leader)' })
  addTasks(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
    @Body() dto: AddSprintTasksDto,
  ) {
    return this.sprints.addTasks(req.user.userId, projectId, sprintId, dto);
  }

  @Post(':sprintId/tasks/:taskId/move')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('sprint:manage', { param: 'sprintId' })
  @ApiOperation({ summary: 'Move a task between two open sprints atomically (Team Leader)' })
  moveTask(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: MoveSprintTaskDto,
  ) {
    return this.sprints.moveTask(req.user.userId, projectId, sprintId, taskId, dto.targetSprintId);
  }

  @Delete(':sprintId/tasks/:taskId')
  @RequirePermission('sprint:manage', { param: 'sprintId' })
  @ApiOperation({ summary: 'Remove a task from a sprint (Team Leader)' })
  removeTask(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ) {
    return this.sprints.removeTask(req.user.userId, projectId, sprintId, taskId);
  }

  @Post(':sprintId/start')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('sprint:manage', { param: 'sprintId' })
  @ApiOperation({
    summary:
      'Start a planned sprint (Team Leader). The current sprint must have all tasks done.',
  })
  start(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
  ) {
    return this.sprints.startSprint(req.user.userId, projectId, sprintId);
  }

  @Post(':sprintId/complete')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('sprint:manage', { param: 'sprintId' })
  @ApiOperation({ summary: 'Complete the active sprint and move unfinished tasks (Team Leader)' })
  complete(
    @Req() req: AuthenticatedRequest,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
    @Body() dto: CompleteSprintDto,
  ) {
    return this.sprints.completeSprint(req.user.userId, projectId, sprintId, dto);
  }
}
