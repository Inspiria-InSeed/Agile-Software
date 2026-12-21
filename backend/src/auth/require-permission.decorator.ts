import { SetMetadata } from '@nestjs/common';
import { getPermission } from './permissions';
import type { PermissionAction } from './permissions';

export const PERMISSION_KEY = 'auth:permission';

export type ResourceIdSource =
  | { param: string; body?: never }
  | { body: string; param?: never };

export interface PermissionRequirement {
  action: PermissionAction;
  source?: ResourceIdSource;
}

/**
 * Example: @RequirePermission('project:read', { param: 'projectId' })
 * The expected resource type comes from the matrix, not client input.
 */
export function RequirePermission(
  action: PermissionAction,
  source?: ResourceIdSource,
) {
  const rule = getPermission(action);
  if (!rule || Boolean(rule.resource) !== Boolean(source)) {
    throw new Error('Permission requires the correct resource ID source');
  }
  if (source && Boolean(source.param) === Boolean(source.body)) {
    throw new Error('Specify exactly one resource ID source');
  }

  return SetMetadata(PERMISSION_KEY, { action, source } satisfies PermissionRequirement);
}
