import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { RequirePermission } from '../auth/require-permission.decorator';
import type { VerifiedAccessIdentity } from '../auth/access-token-verification.service';
import { CreateTeamDto } from './dto/create-team.dto';
import { AddStudentsDto } from './dto/add-students.dto';
import { AppointLeaderDto } from './dto/appoint-leader.dto';
import { ListTeamsQueryDto } from './dto/list-teams-query.dto';
import { TeamsService } from './teams.service';

type AuthenticatedRequest = Request & { user: VerifiedAccessIdentity };

@ApiTags('Teams')
@ApiBearerAuth('access-token')
@Controller('teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  @RequirePermission('team:list')
  @ApiOperation({ summary: 'List teams, including free and occupied teams' })
  @ApiOkResponse({ description: 'Paginated team summaries and total count' })
  @ApiResponse({ status: 400, description: 'Invalid query parameters' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Only teachers can list all teams' })
  listTeams(@Query() query: ListTeamsQueryDto) {
    return this.teamsService.listTeams(query);
  }

  @Get(':id')
  @RequirePermission('team:read', { param: 'id' })
  @ApiOperation({ summary: 'Get team details and members' })
  @ApiOkResponse({ description: 'Team, leader, members and active project' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 404, description: 'Team not found or inaccessible' })
  getTeamDetails(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.teamsService.getTeamDetails(request.user.userId, id);
  }

  @Post()
  @RequirePermission('team:create')
  @ApiOperation({ summary: 'Create a free team with optional student membership' })
  @ApiBody({ type: CreateTeamDto })
  @ApiCreatedResponse({ description: 'Team created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid team or student details' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Only teachers can create teams' })
  @ApiResponse({ status: 409, description: 'A selected student already belongs to a team' })
  createTeam(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateTeamDto,
  ) {
    return this.teamsService.createTeam(request.user.userId, dto);
  }

  @Post(':id/members')
  @RequirePermission('team:manage-members', { param: 'id' })
  @ApiOperation({ summary: 'Add selected active students to a team' })
  @ApiBody({ type: AddStudentsDto })
  @ApiCreatedResponse({ description: 'Members added successfully' })
  @ApiResponse({ status: 400, description: 'Invalid or inactive students' })
  @ApiResponse({ status: 403, description: 'Only teachers can manage membership' })
  @ApiResponse({ status: 404, description: 'Team not found or inaccessible' })
  @ApiResponse({ status: 409, description: 'A selected student already belongs to a team' })
  addStudents(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AddStudentsDto,
  ) {
    return this.teamsService.addStudents(request.user.userId, id, dto);
  }

  @Delete(':id/members/:studentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('team:manage-members', { param: 'id' })
  @ApiOperation({ summary: 'Remove a student from a team' })
  @ApiNoContentResponse({ description: 'Membership removed' })
  @ApiResponse({ status: 403, description: 'Only teachers can manage membership' })
  @ApiResponse({ status: 404, description: 'Team or membership not found' })
  removeStudent(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
  ) {
    return this.teamsService.removeStudent(request.user.userId, id, studentId);
  }

  @Patch(':id/leader')
  @RequirePermission('team:appoint-leader', { param: 'id' })
  @ApiOperation({ summary: 'Appoint or replace the team leader' })
  @ApiBody({ type: AppointLeaderDto })
  @ApiOkResponse({ description: 'Leader appointed' })
  @ApiResponse({ status: 400, description: 'Leader must be an active student member' })
  @ApiResponse({ status: 403, description: 'Only teachers can appoint a leader' })
  @ApiResponse({ status: 404, description: 'Team not found or inaccessible' })
  appointLeader(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AppointLeaderDto,
  ) {
    return this.teamsService.appointLeader(request.user.userId, id, dto);
  }
}
