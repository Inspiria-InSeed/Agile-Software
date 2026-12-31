import { authorizedRequest, authorizedDownload } from './client.ts'

export interface Page<T> { items: T[]; total: number; page: number; limit: number }
export const priorities = ['LOW', 'MEDIUM', 'HIGH'] as const
export type Priority = typeof priorities[number]
export type Completion = { destination?: never } | { destination: 'BACKLOG' } | { destination: 'SPRINT'; targetSprintId: string }
export interface Person { id: string; name: string }
export interface Account extends Person {
  email: string
  globalRole: 'TEACHER' | 'STUDENT'
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED'
}
export interface Project {
  id: string; key: string; title: string; description: string | null
  type: string; createdAt: string; archivedAt: string | null
  owningTeamId: string | null; owningTeam?: Person | null
}
export interface TeamSummary {
  id: string; name: string; createdAt: string; leaderId: string | null; leader: Person | null
  memberCount: number; memberPreview?: Person[]
  activeProject: { id: string; title: string; key: string } | null
  availability: 'FREE' | 'OCCUPIED'
}
export interface Member {
  id: string; userId: string; joinedAt: string; role: 'LEADER' | 'MEMBER'
  user: Person & { status: Account['status'] }
}
export interface Team extends TeamSummary { members: Member[] }
export interface Story {
  id: string; projectId: string; key: string; title: string; description: string | null
  createdAt: string; updatedAt: string
}
export interface Task extends Story {
  status: string; priority: string; dueDate: string | null; assigneeId: string | null
  assignee: Person | null; story: { id: string; key: string; title: string } | null
  sprint: { id: string; name: string; status: string } | null
}
export interface Progress {
  total: number; todo: number; inProgress: number; inReview: number
  changesRequested: number; done: number; percentComplete: number
}
export interface SprintChanges {
  name?: string; goal?: string; plannedStartDate?: string; plannedEndDate?: string
  addTaskIds?: string[]; removeTaskIds?: string[]
}
export interface SprintInfo {
  id: string; projectId: string; name: string; goal: string | null
  status: 'PLANNED' | 'ACTIVE' | 'COMPLETED'
  plannedStartDate: string | null; plannedEndDate: string | null
  createdAt: string; startedAt: string | null; completedAt: string | null
  progress: Progress
}
export interface SprintTask {
  id: string; issueNumber: number; title: string; assigneeId: string | null
  status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'DONE'
  priority: Priority; storyPoints: number | null; addedAt: string | null; committed?: boolean
}
export interface SprintDetail extends SprintInfo {
  tasks: SprintTask[]
  committedPoints?: number; completedPoints?: number; remainingPoints?: number
}
export interface Overview {
  project: Project & { status: string }; storyCount: number; taskCount: number
  percentComplete: number; taskProgress: Progress
  currentSprint: { id: string; name: string; goal: string | null; status: string; plannedStartDate: string | null; plannedEndDate: string | null; progress: Progress } | null
  recentWorkUpdates: { id: string; targetType: string; targetId: string; actorName: string | null; action: string; targetTitle: string | null; createdAt: string }[]
}
// Assigned students receive a summary, without the supervisor audit feed.
export interface StudentOverviewData {
  project: Pick<Project, 'id' | 'archivedAt'> & { status?: string }
  percentComplete: number
  currentSprint: Overview['currentSprint']
}

export interface DocumentRecord {
  id: string; projectId: string; filename: string; sizeBytes: number; mediaType: string
  createdAt: string; uploader: Person | null
}
export const initial = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((s) => s[0]).join('').toUpperCase()
export const date = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
export const label = (value: string) => value.toLowerCase().replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())
const path = (id: string) => `/projects/${encodeURIComponent(id)}`
const teamPath = (id: string) => `/teams/${encodeURIComponent(id)}`
const accountPath = (id: string) => `/teacher/accounts/${encodeURIComponent(id)}`
const body = (method: string, value: unknown): RequestInit => ({ method, body: JSON.stringify(value) })
const query = (params: Record<string, string | number | undefined>) => {
  const values = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') values.set(key, String(value))
  return `?${values}`
}

// Fetch every page for client-side filtering/selection; do not silently truncate at API defaults.
export async function listAll<T>(endpoint: string, filters: Record<string, string | number | undefined> = {}): Promise<T[]> {
  const items: T[] = []
  for (let page = 1; ; page++) {
    const result = await authorizedRequest<Page<T>>(endpoint + query({ ...filters, page, limit: 100 }))
    if (!Array.isArray(result.items) || !Number.isSafeInteger(result.total) || result.total < 0 || result.page !== page) {
      throw new Error('Invalid list response. Please refresh.')
    }
    items.push(...result.items)
    if (items.length >= result.total) return items
    if (!result.items.length) throw new Error('The list changed while loading. Please refresh.')
  }
}

export const api = {
  projects: () => listAll<Project>('/projects'),
  project: (id: string) => authorizedRequest<Project>(path(id)),
  createProject: (input: { title: string; key: string; description: string }) =>
    authorizedRequest<Project>('/projects', body('POST', { ...input, type: 'SCRUM' })),
  overview: (id: string) => authorizedRequest<Overview>(path(id) + '/overview'),
  workHistory: (id: string) => listAll<Overview['recentWorkUpdates'][number]>(path(id) + '/overview/updates'),
  studentOverview: async (id: string): Promise<StudentOverviewData> => {
    const data = await authorizedRequest<StudentOverviewData>(path(id) + '/overview')
    if (data.project?.id !== id || !Number.isFinite(data.percentComplete) ||
        data.percentComplete < 0 || data.percentComplete > 100) {
      throw new Error('Invalid project progress. Please retry.')
    }
    return data
  },
  teams: () => listAll<TeamSummary>('/teams'),
  team: (id: string) => authorizedRequest<Team>(teamPath(id)),
  createTeam: (name: string, studentIds: string[]) => authorizedRequest<TeamSummary>('/teams', body('POST', { name, studentIds })),
  assignTeam: (projectId: string, teamId: string) => authorizedRequest<Project>(path(projectId) + '/team', body('PATCH', { teamId })),
  createAndAssign: (projectId: string, name: string, studentIds: string[]) => authorizedRequest<Project>(path(projectId) + '/team', body('POST', { name, studentIds })),
  addMembers: (teamId: string, studentIds: string[]) => authorizedRequest(teamPath(teamId) + '/members', body('POST', { studentIds })),
  removeMember: (teamId: string, userId: string) => authorizedRequest(teamPath(teamId) + '/members/' + encodeURIComponent(userId), { method: 'DELETE' }),
  appointLeader: (teamId: string, studentId: string) => authorizedRequest(teamPath(teamId) + '/leader', body('PATCH', { studentId })),
  accounts: () => listAll<Account>('/teacher/accounts'),
  studentCount: async () => (await authorizedRequest<Page<Account>>('/teacher/accounts?role=STUDENT&limit=1')).total,
  availableStudents: async () => {
    const [students, teams] = await Promise.all([listAll<Account>('/teacher/accounts', { role: 'STUDENT', status: 'ACTIVE' }), listAll<TeamSummary>('/teams')])
    const details = await Promise.all(teams.map((team) => authorizedRequest<Team>(teamPath(team.id))))
    const assigned = new Set(details.flatMap((team) => team.members.map((member) => member.userId)))
    return students.filter((student) => !assigned.has(student.id))
  },
  createAccount: (input: { name: string; email: string; globalRole: Account['globalRole']; password?: string }) =>
    authorizedRequest<Account>('/teacher/accounts', body('POST', input)),
  updateStatus: (id: string, status: Account['status']) => authorizedRequest<Account>(accountPath(id) + '/status', body('PATCH', { status })),
  updateRole: (id: string, globalRole: Account['globalRole']) => authorizedRequest<Account>(accountPath(id) + '/role', body('PATCH', { globalRole })),
  stories: (id: string) => listAll<Story>(path(id) + '/stories'),
  story: (id: string, storyId: string) => authorizedRequest<Story>(path(id) + '/stories/' + encodeURIComponent(storyId)),
  createStory: (id: string, title: string, description: string) => authorizedRequest<Story>(path(id) + '/stories', body('POST', { title, description })),
  tasks: (id: string) => listAll<Task>(path(id) + '/tasks'),
  task: (id: string, taskId: string) => authorizedRequest<Task>(path(id) + '/tasks/' + encodeURIComponent(taskId)),
  assignTask: (id: string, taskId: string, assigneeId: string, expectedAssigneeId: string | null, expectedStatus: string) =>
    authorizedRequest<Task>(path(id) + '/tasks/' + encodeURIComponent(taskId) + '/assignee',
      body('PATCH', { assigneeId, expectedAssigneeId, expectedStatus })),
  setPriority: (id: string, taskId: string, priority: Priority, expectedPriority: string) =>
    authorizedRequest<Task>(path(id) + '/tasks/' + encodeURIComponent(taskId) + '/priority',
      body('PATCH', { priority, expectedPriority })),
  sprints: (id: string) => authorizedRequest<SprintInfo[]>(path(id) + '/sprints'),
  sprint: (id: string, sprintId: string) =>
    authorizedRequest<SprintDetail>(path(id) + '/sprints/' + encodeURIComponent(sprintId)),
  updateSprint: (id: string, sprintId: string, changes: SprintChanges) =>
    authorizedRequest(path(id) + '/sprints/' + encodeURIComponent(sprintId), body('PATCH', changes)),
  completeSprint: (id: string, sprintId: string, input: Completion) =>
    authorizedRequest(path(id) + '/sprints/' + encodeURIComponent(sprintId) + '/complete', body('POST', input)),
  documents: (id: string) => listAll<DocumentRecord>(path(id) + '/documents'),
  upload: (id: string, files: File[]) => {
    const form = new FormData()
    files.forEach((file) => form.append('files', file))
    return authorizedRequest<{ items: DocumentRecord[] }>(path(id) + '/documents', { method: 'POST', body: form })
  },
  download: (id: string, documentId: string) => authorizedDownload(path(id) + '/documents/' + encodeURIComponent(documentId) + '/download'),
}
