import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  canRoleAttemptAction,
  PERMISSION_MATRIX,
} from './permissions';
import {
  PERMISSION_KEY,
  PermissionRequirement,
} from './require-permission.decorator';
import { TeamScopeService } from './team-scope.service';

@Injectable()
export class PolicyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly teamScope: TeamScopeService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement = this.reflector.getAllAndOverride<
      PermissionRequirement | PermissionRequirement['action']
    >(
      PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requirement) {
      return true;
    }

    const action =
      typeof requirement === 'string'
        ? requirement
        : requirement.action;
    const resource =
      typeof requirement === 'string'
        ? undefined
        : requirement.resource;
    const request = context.switchToHttp().getRequest<{
      params?: Record<string, unknown>;
      body?: Record<string, unknown>;
      user?: {
        id?: string;
        globalRole?: string;
        role?: string;
        status?: string;
      };
    }>();
    const user = request.user;

    if (!user?.id) {
      throw new UnauthorizedException('Authentication required');
    }

    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException('Account is not active');
    }

    const role = user.globalRole ?? user.role;
    const rule = PERMISSION_MATRIX[action];

    if (rule.scope === 'ALL') {
      if (!canRoleAttemptAction(role, action).allowed) {
        throw new ForbiddenException(
          'Insufficient permissions for this action',
        );
      }

      return true;
    }

    if (!resource) {
      throw new ForbiddenException('Insufficient permissions for this action');
    }

    const rawResourceId = resource.idParam
      ? request.params?.[resource.idParam]
      : request.body?.[resource.idBody as string];

    if (typeof rawResourceId !== 'string' || !rawResourceId) {
      throw new ForbiddenException('A scoped resource is required');
    }

    await this.teamScope.assertResourceAccess({
      userId: user.id,
      globalRole: role,
      resource: resource.type,
      resourceId: rawResourceId,
      action,
      notFoundIfMissing: resource.notFoundIfMissing,
    });

    return true;
  }
}
