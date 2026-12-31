import { Controller, Get, Param, ParseUUIDPipe, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { VerifiedAccessIdentity } from '../auth/access-token-verification.service';
import { RequirePermission } from '../auth/require-permission.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { OverviewService } from './overview.service';

@ApiTags('Project overview')
@ApiBearerAuth('access-token')
@Controller('projects/:projectId/overview')
export class OverviewController {
  constructor(private readonly overview: OverviewService) {}

  @Get()
  @RequirePermission('project:read', { param: 'projectId' })
  @ApiOperation({
    summary: 'Project and active sprint progress, with recent activity for supervisors',
  })
  getOverview(
    @Req() req: Request & { user: VerifiedAccessIdentity },
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.overview.getOverview(req.user.userId, projectId);
  }

  @Get('updates')
  @RequirePermission('project:overview', { param: 'projectId' })
  @ApiOperation({ summary: 'Project history, newest first (teacher or team leader)' })
  listUpdates(
    @Req() req: Request & { user: VerifiedAccessIdentity },
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Query() query: PaginationDto,
  ) {
    return this.overview.listUpdates(req.user.userId, projectId, query);
  }
}
