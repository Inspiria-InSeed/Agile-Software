export type AppRole = 'TEACHER' | 'LEADER' | 'STUDENT';

export type PermissionAction =
  | 'team:read'
  | 'team:update'
  | 'team:manage_members'
  | 'project:read'
  | 'project:write'
  | 'sprint:read'
  | 'sprint:write'
  | 'issue:read'
  | 'issue:write'
  | 'user:manage';

export type ScopeType = 'ALL' | 'TEAM_MEMBER' | 'TEAM_LEADER';

export interface PermissionRule {
  roles: AppRole[];
  scope: ScopeType;
}

export const PERMISSION_MATRIX: Record<PermissionAction, PermissionRule> = {
  'user:manage': { roles: ['TEACHER'], scope: 'ALL' },
  'team:read': { roles: ['TEACHER', 'LEADER', 'STUDENT'], scope: 'TEAM_MEMBER' },
  'team:update': { roles: ['TEACHER', 'LEADER'], scope: 'TEAM_LEADER' },
  'team:manage_members': { roles: ['TEACHER', 'LEADER'], scope: 'TEAM_LEADER' },
  'project:read': { roles: ['TEACHER', 'LEADER', 'STUDENT'], scope: 'TEAM_MEMBER' },
  'project:write': { roles: ['TEACHER', 'LEADER'], scope: 'TEAM_LEADER' },
  'sprint:read': { roles: ['TEACHER', 'LEADER', 'STUDENT'], scope: 'TEAM_MEMBER' },
  'sprint:write': { roles: ['TEACHER', 'LEADER', 'STUDENT'], scope: 'TEAM_MEMBER' },
  'issue:read': { roles: ['TEACHER', 'LEADER', 'STUDENT'], scope: 'TEAM_MEMBER' },
  'issue:write': { roles: ['TEACHER', 'LEADER', 'STUDENT'], scope: 'TEAM_MEMBER' },
};

export function canRoleAttemptAction(
  role: string | undefined,
  action: PermissionAction,
): { allowed: boolean; rule: PermissionRule } {
  const rule = PERMISSION_MATRIX[action];
  if (!role) {
    return { allowed: false, rule };
  }
  const normalized = role.toUpperCase() as AppRole;
  return {
    allowed: rule.roles.includes(normalized),
    rule,
  };
}
