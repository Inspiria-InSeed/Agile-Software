// Resolve the workspace and recent notifications for the active project.
import { DEMO_USER, getSession } from './auth'
import { getProjectTeamAssignment } from './teamsApi'
import type { ApiResult, WorkspaceContext } from '../types'

import { project } from './demoData'
import { currentActivity } from './projectHistory'

export async function getProjects(): Promise<ApiResult<{ id: string; title: string }[]>> {
  const { id, title } = project
  return { data: [{ id, title }], error: null }
}

export async function getWorkspaceContext(projectId = project.id): Promise<ApiResult<WorkspaceContext>> {
  try {
    if (projectId !== project.id) {
      return { data: null, error: 'The requested project could not be found.' }
    }
    const activeUser = getSession()?.user
    // Only the local preview may substitute a fixture identity.
    const preview = import.meta.env.DEV && (!activeUser || activeUser.id === DEMO_USER.id)
      ? new URLSearchParams(window.location.search).get('student') : null
    if (!preview && !activeUser) return { data: null, error: 'Please sign in to open your workspace.' }

    const team = await getProjectTeamAssignment()
    if (!team.data) return { data: null, error: team.error ?? 'Unable to load project team.' }
    const members = team.data.assignedTeam?.members ?? []
    const member = preview
      ? members.find((person) => person.id === preview)
      : members.find((person) => person.id === activeUser?.id)
        ?? members.find((person) => person.email.toLowerCase() === activeUser?.email.toLowerCase())
    const teacher = !preview && activeUser?.globalRole === 'TEACHER'
    // The demo roster is seeded. Keep ordinary signed-in students usable even
    // when their real account has no matching fixture. Never infer leadership.
    const identity = preview ? member : teacher ? activeUser : member ?? activeUser
    if (!identity) return { data: null, error: 'The selected preview member was not found.' }
    // Leadership belongs to the assigned team, never the global account.
    const role = teacher ? 'Teacher' : member?.isLeader ? 'Team Leader' : 'Student'
    return {
      data: {
        project: { ...project },
        currentUser: {
          id: identity.id,
          name: identity.name,
          email: identity.email,
          role,
        },
        activity: currentActivity(projectId, role, identity.id),
      },
      error: null,
    }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load workspace data.' }
  }
}
