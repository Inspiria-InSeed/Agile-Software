import { Controller, Get, Param, ParseUUIDPipe, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { VerifiedAccessIdentity } from '../auth/access-token-verification.service';
import { RequirePermission } from '../auth/require-permission.decorator';
import { OverviewService } from './overview.service';

@ApiTags('Project overview')
@ApiBearerAuth('access-token')
@Controller('projects/:projectId/overview')
export class OverviewController {
  constructor(private readonly overview: OverviewService) {}

  @Get()
  @RequirePermission('project:overview', { param: 'projectId' })
  @ApiOperation({
    summary: 'View the project progress, active sprint and recent work updates',
  })
  getOverview(
    @Req() req: Request & { user: VerifiedAccessIdentity },
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.overview.getOverview(req.user.userId, projectId);
  }
}
