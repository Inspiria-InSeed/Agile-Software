// Project metadata, signed-in profile, and activity seed data stay outside the page components.
import { DEMO_USER, getSession } from './auth'
import type { ApiResult, WorkspaceContext } from '../types'

const workspaceFixture: Omit<WorkspaceContext, 'currentUser'> = {
  project: {
    id: 'agile-software',
    code: 'AS',
    title: 'Agile Software',
    description: 'Student project workspace',
    status: 'In progress',
    createdAt: '2026-12-21',
  },
  activity: [
    { id: 'activity-created', title: 'Project created', description: 'The project workspace was created.', dateLabel: '21 Dec', tone: 'blue' },
    { id: 'activity-team', title: 'Team assigned', description: 'A team is now working on this project.', dateLabel: '22 Dec', tone: 'gold' },
    { id: 'activity-progress', title: 'Project is in progress', description: 'Work has started on the project.', dateLabel: 'Today', tone: 'green' },
  ],
}

export async function getProjects(): Promise<ApiResult<{ id: string; title: string }[]>> {
  const { id, title } = workspaceFixture.project
  return { data: [{ id, title }], error: null }
}

export async function getWorkspaceContext(projectId = workspaceFixture.project.id): Promise<ApiResult<WorkspaceContext>> {
  try {
    if (projectId !== workspaceFixture.project.id) {
      return { data: null, error: 'The requested project could not be found.' }
    }
    const activeUser = getSession()?.user ?? DEMO_USER
    return {
      data: {
        ...workspaceFixture,
        project: { ...workspaceFixture.project },
        currentUser: {
          id: activeUser.id,
          name: activeUser.name,
          email: activeUser.email,
          role: activeUser.globalRole === 'TEACHER' ? 'Teacher' : 'Student',
        },
        activity: workspaceFixture.activity.map((item) => ({ ...item })),
      },
      error: null,
    }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load workspace data.' }
  }
}
