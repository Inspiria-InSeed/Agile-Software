import { getSession } from './auth'
import { api, type Project, type Team as ServerTeam } from './workspace'
import type { ApiResult, Team, WorkspaceContext } from '../types'

export async function result<T>(action: () => Promise<T>): Promise<ApiResult<T>> {
  try {
    return { data: await action(), error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Request failed.' }
  }
}

export const getProjects = () => result(api.projects)
export type LiveProject = { record: Project; team: ServerTeam | null; context: WorkspaceContext }

export async function openProject(id: string): Promise<LiveProject> {
  const user = getSession()?.user
  if (!user || !id) throw new Error('Choose a project from your workspace.')
  const record = await api.project(id)
  if (record.id !== id) throw new Error('Project does not match the requested workspace.')
  const team = record.owningTeamId ? await api.team(record.owningTeamId) : null
  const member = team?.members.find((person) => person.userId === user.id)
  const teacher = user.globalRole === 'TEACHER'
  if (!teacher && !member) throw new Error('You are no longer assigned to this project.')
  const role = teacher ? 'Teacher' : member && team?.leaderId === user.id ? 'Team Leader' : 'Student'
  return {
    record, team,
    context: {
      project: {
        id, title: record.title, code: record.key, description: record.description ?? '',
        createdAt: record.createdAt.slice(0, 10), status: record.archivedAt ? 'Archived' : 'Active',
      },
      currentUser: { id: user.id, name: user.name, email: user.email, role },
      activity: [],
    },
  }
}

export function roster(team: ServerTeam | null): Team | null {
  if (!team) return null
  return {
    id: team.id, name: team.name, status: team.activeProject ? 'Occupied' : 'Free',
    members: team.members.map(({ user, userId, joinedAt, role }) => ({
      id: userId, name: user.name, avatar: '', email: '', joinedAt, isLeader: role === 'LEADER',
    })),
  }
}
