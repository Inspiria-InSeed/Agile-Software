import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { VerifiedAccessIdentity } from './access-token-verification.service';
import { AUTHENTICATED_ROUTE } from './authenticated.decorator';
import { PUBLIC_ROUTE } from './public.decorator';
import { PERMISSION_KEY } from './require-permission.decorator';
import type { PermissionRequirement } from './require-permission.decorator';
import { TeamScopeService } from './team-scope.service';

@Injectable()
export class PolicyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly scope: TeamScopeService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const requirement = this.reflector.getAllAndOverride<PermissionRequirement>(
      PERMISSION_KEY,
      targets,
    );
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets);
    const authenticatedOnly = this.reflector.getAllAndOverride<boolean>(
      AUTHENTICATED_ROUTE,
      targets,
    );

    if (isPublic && !requirement && !authenticatedOnly) return true;

    const request = context.switchToHttp().getRequest<{
      user?: VerifiedAccessIdentity;
      params?: Record<string, unknown>;
      body?: Record<string, unknown>;
    }>();

    if (!request.user?.userId) {
      throw new UnauthorizedException('Authentication required');
    }
    if (isPublic) {
      throw new ForbiddenException('Conflicting route authorization');
    }
    if (!requirement) {
      // New controllers must state which policy applies.
      if (authenticatedOnly) return true;
      throw new ForbiddenException('Permission policy is not configured');
    }

    const source = requirement.source;
    const rawId = source?.param
      ? request.params?.[source.param]
      : source?.body
        ? request.body?.[source.body]
        : undefined;
    const resourceId = typeof rawId === 'string' ? rawId : undefined;

    await this.scope.assertPermission(
      request.user.userId,
      requirement.action,
      resourceId,
    );
    return true;
  }
}
