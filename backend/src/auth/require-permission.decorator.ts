import { SetMetadata } from '@nestjs/common';
import { PERMISSION_MATRIX, PermissionAction } from './permissions';

export const PERMISSION_KEY = 't015_permission';

export type ScopedResourceType =
  | 'team'
  | 'project'
  | 'sprint'
  | 'issue';

export interface ScopedResource {
  type: ScopedResourceType;
  idParam?: string;
  idBody?: string;
  notFoundIfMissing?: boolean;
}

export interface PermissionRequirement {
  action: PermissionAction;
  resource?: ScopedResource;
}

export function RequirePermission(
  action: PermissionAction,
  resource?: ScopedResource,
) {
  const { scope } = PERMISSION_MATRIX[action];

  if (scope !== 'ALL' && !resource) {
    throw new Error(
      `${action} requires a resource ID for team-scope authorization`,
    );
  }

  if (
    resource &&
    (Boolean(resource.idParam) === Boolean(resource.idBody))
  ) {
    throw new Error(
      'A scoped permission must identify exactly one route or body ID',
    );
  }

  return SetMetadata(PERMISSION_KEY, {
    action,
    resource,
  } satisfies PermissionRequirement);
}
