/**
 * T015 permission rules for the agreed MVP user stories.
 * LEADER is a team-specific role, never a global account role.
 */
export type AppRole = 'TEACHER' | 'LEADER' | 'STUDENT';
export type ResourceType = 'team' | 'project' | 'story' | 'task' | 'sprint';

export interface PermissionRule {
  readonly roles: readonly AppRole[];
  readonly resource: ResourceType | null;
  // Additional task restrictions for a regular team member.
  readonly studentTaskAccess?: 'OWN_OR_AVAILABLE' | 'OWN' | 'AVAILABLE';
}

const EVERY_ROLE = ['TEACHER', 'LEADER', 'STUDENT'] as const;
const SUPERVISORS = ['TEACHER', 'LEADER'] as const;

export const PERMISSIONS = {
  'user:manage': { roles: ['TEACHER'], resource: null },
  'team:create': { roles: ['TEACHER'], resource: null },
  'team:list': { roles: ['TEACHER'], resource: null },
  'team:read': { roles: EVERY_ROLE, resource: 'team' },
  'team:manage-members': { roles: ['TEACHER'], resource: 'team' },
  'team:appoint-leader': { roles: ['TEACHER'], resource: 'team' },
  'project:create': { roles: ['TEACHER'], resource: null },
  'project:list': { roles: EVERY_ROLE, resource: null },
  'project:read': { roles: EVERY_ROLE, resource: 'project' },
  'project:assign-team': { roles: ['TEACHER'], resource: 'project' },
  'project:overview': { roles: SUPERVISORS, resource: 'project' },
  'document:list': { roles: EVERY_ROLE, resource: 'project' },
  'document:read': { roles: EVERY_ROLE, resource: 'project' },
  'document:upload': { roles: EVERY_ROLE, resource: 'project' },
  'story:create': { roles: ['TEACHER'], resource: 'project' },
  'story:list': { roles: SUPERVISORS, resource: 'project' },
  'story:read': { roles: SUPERVISORS, resource: 'story' },
  'task:create': { roles: ['LEADER'], resource: 'story' },
  'task:list': { roles: EVERY_ROLE, resource: 'project' },
  'task:read': { roles: EVERY_ROLE, resource: 'task', studentTaskAccess: 'OWN_OR_AVAILABLE' },
  'task:assign': { roles: ['LEADER'], resource: 'task' },
  'task:manage': { roles: ['LEADER'], resource: 'task' },
  'task:claim': { roles: ['LEADER', 'STUDENT'], resource: 'task', studentTaskAccess: 'AVAILABLE' },
  'task:update-progress': { roles: ['LEADER', 'STUDENT'], resource: 'task', studentTaskAccess: 'OWN' },
  'sprint:create': { roles: ['LEADER'], resource: 'project' },
  'sprint:list': { roles: SUPERVISORS, resource: 'project' },
  'sprint:read': { roles: SUPERVISORS, resource: 'sprint' },
  'sprint:manage': { roles: ['LEADER'], resource: 'sprint' },
} as const satisfies Record<string, PermissionRule>;

export type PermissionAction = keyof typeof PERMISSIONS;

export function getPermission(action: PermissionAction): PermissionRule {
  return PERMISSIONS[action];
}
