import { getSession } from './auth'
import { authorizedRequest } from './client'
import { api, type Priority, type Task } from './workspace'
import { result } from './workspaceApi'
import type { AssigneeOption, Sprint, TaskItem, TaskStatus } from '../types'

export const TASK_STATUS_LABELS = {
  todo: 'To do',
  inProgress: 'In progress',
  inReview: 'In review',
  complete: 'Complete',
  changesRequested: 'Changes requested',
} as const

export const SPRINT_STATUS_LABELS = {
  planned: 'Planned',
  active: 'Active',
  completed: 'Completed',
} as const

export interface TaskBoard {
  tasks: TaskItem[]
  sprints: Sprint[]
  assignees: AssigneeOption[]
}
export type StudentTaskAction =
  | { kind: 'claim' }
  | { kind: 'status'; status: TaskStatus; previous: TaskStatus }

const statusMap = { TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review', DONE: 'Complete', CHANGES_REQUESTED: 'Changes requested' } as const
const sprintStatuses = { PLANNED: 'Planned', ACTIVE: 'Active', COMPLETED: 'Completed' } as const
interface ServerSprint {
  id: string; name: string; projectId: string; status: keyof typeof sprintStatuses
  plannedStartDate: string | null; plannedEndDate: string | null; goal: string | null; createdAt: string
}

const root = (projectId: string) => '/projects/' + encodeURIComponent(projectId)
const sprintPath = (projectId: string, sprintId: string) => root(projectId) + '/sprints/' + encodeURIComponent(sprintId)
const post = (body: object = {}) => ({ method: 'POST', body: JSON.stringify(body) })

function taskView(task: Task): TaskItem {
  const status = statusMap[task.status as keyof typeof statusMap]
  if (!status) throw new Error('Unknown task status.')
  return {
    id: task.id, projectId: task.projectId, key: task.key, title: task.title,
    priority: task.priority, storyLabel: task.story ? task.story.key + ' · ' + task.story.title : undefined,
    description: task.description ?? '', dueDate: task.dueDate?.slice(0, 10),
    status, assigneeId: task.assigneeId, storyId: task.story?.id ?? null,
    sprintId: task.sprint?.id ?? null, sprintName: task.sprint?.name, createdAt: task.createdAt,
  }
}

function sprintView(item: ServerSprint, i: number): Sprint {
  return {
    id: item.id, name: item.name, number: i + 1, projectId: item.projectId,
    status: sprintStatuses[item.status], startsAt: item.plannedStartDate?.slice(0, 10) ?? '',
    endsAt: item.plannedEndDate?.slice(0, 10) ?? '', goal: item.goal ?? '', createdAt: item.createdAt,
  }
}

export async function loadBoard(id: string, supervisor: boolean): Promise<TaskBoard> {
  const [tasks, sprints] = await Promise.all([
    api.tasks(id),
    supervisor ? authorizedRequest<ServerSprint[]>(root(id) + '/sprints') : Promise.resolve([]),
  ])
  const people = new Map<string, AssigneeOption>()
  for (const { assignee } of tasks) if (assignee) people.set(assignee.id, { ...assignee, email: '' })
  return { tasks: tasks.map(taskView), assignees: [...people.values()], sprints: sprints.map(sprintView) }
}
export const getTaskBoard = (id: string, supervisor = true) => result(() => loadBoard(id, supervisor))
export const isAvailableTask = (task: TaskItem) => !task.assigneeId && task.status === 'To do'

export function createTask(input: Pick<TaskItem, 'projectId' | 'title' | 'description' | 'storyId'> & { assigneeId?: string; priority: Priority }) {
  return result(async () => {
    if (!input.storyId) throw new Error('Select a story first.')
    const url = root(input.projectId) + '/stories/' + encodeURIComponent(input.storyId) + '/tasks'
    return taskView(await authorizedRequest<Task>(url, post({
      title: input.title, description: input.description, assigneeId: input.assigneeId, priority: input.priority,
    })))
  })
}

function statusCode(value: TaskStatus) {
  const code = Object.keys(statusMap).find((key) => statusMap[key as keyof typeof statusMap] === value)
  if (!code) throw new Error('Unknown task status.')
  return code
}

export function assignTask(task: TaskItem, assigneeId: string) {
  return api.assignTask(task.projectId, task.id, assigneeId, task.assigneeId, statusCode(task.status))
}

export function saveStudentTask(projectId: string, id: string, actor: string, action: StudentTaskAction) {
  return result(async () => {
    if (!actor || getSession()?.user.id !== actor) throw new Error('Sign in again before saving.')
    const path = root(projectId) + '/tasks/' + encodeURIComponent(id)
    if (action.kind === 'claim') return taskView(await authorizedRequest<Task>(path + '/claim', post()))
    const status = statusCode(action.status)
    if (!status || action.status === 'Changes requested') throw new Error('Choose a valid progress status.')
    const current = taskView(await api.task(projectId, id))
    if (current.status !== action.previous || current.assigneeId !== actor) throw new Error('This task changed. Refresh before saving.')
    return taskView(await authorizedRequest<Task>(path + '/status', { method: 'PATCH', body: JSON.stringify({ status }) }))
  })
}

export function createSprint(id: string, input: { name: string; goal: string; startsAt: string; endsAt: string }) {
  return result(() => authorizedRequest<ServerSprint>(root(id) + '/sprints', post({
    name: input.name, goal: input.goal, plannedStartDate: input.startsAt, plannedEndDate: input.endsAt,
  })))
}

export function startSprint(sprint: Sprint, selected: string[], tasks: TaskItem[]) {
  return result(async () => {
    const path = sprintPath(sprint.projectId, sprint.id)
    const additions = selected.filter((id) => tasks.some((task) => task.id === id && !task.sprintId))
    if (additions.length > 50) throw new Error('Add up to 50 backlog tasks at a time.')
    if (additions.length) await authorizedRequest(path + '/tasks', post({ taskIds: additions }))
    return authorizedRequest<ServerSprint>(path + '/start', post())
  })
}

export async function moveTaskTo(task: TaskItem, destination: string | null) {
  const from = task.sprintId
  if (from === destination) return
  const tasksIn = (id: string) => sprintPath(task.projectId, id) + '/tasks'
  if (from) await authorizedRequest(tasksIn(from) + '/' + encodeURIComponent(task.id), { method: 'DELETE' })
  if (destination) {
    try {
      await authorizedRequest(tasksIn(destination), post({ taskIds: [task.id] }))
    } catch (err) {
      if (from) throw new Error('Removed from the previous sprint. Check the refreshed board before retrying the move.', { cause: err })
      throw err
    }
  }
}
