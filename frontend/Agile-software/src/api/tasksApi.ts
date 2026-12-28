// Sprint/task fixtures, persistence, and mutations are kept behind typed async API methods.
import { getProjectTeamAssignment } from './teamsApi'
import { getWorkspaceContext } from './workspaceApi'
import type { ApiResult, AssigneeOption, Sprint, TaskItem, TaskStatus } from '../types'

export const TASK_STATUS_LABELS = {
  todo: 'To do',
  inProgress: 'In progress',
  complete: 'Complete',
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

interface StoredTaskData {
  tasks: TaskItem[]
  sprints: Sprint[]
}

const storageKey = 'agile-software-task-board'
const boardFixture: StoredTaskData = {
  sprints: [
    {
      id: 'sprint-1',
      projectId: 'agile-software',
      number: 1,
      name: 'Sprint 1',
      status: SPRINT_STATUS_LABELS.active,
      startsAt: '2026-12-21',
      endsAt: '2027-01-04',
      goal: 'Deliver the first team workspace capabilities.',
    },
  ],
  tasks: [
    { id: 'task-1', key: 'AS-101', projectId: 'agile-software', storyId: 'story-1', sprintId: 'sprint-1', title: 'Set up project workspace', description: 'Prepare the project workspace for the team.', assigneeId: 'student-1', status: TASK_STATUS_LABELS.complete },
    { id: 'task-2', key: 'AS-102', projectId: 'agile-software', storyId: 'story-2', sprintId: 'sprint-1', title: 'Plan the first sprint', description: 'Agree on scope and sprint priorities.', assigneeId: 'student-2', status: TASK_STATUS_LABELS.inProgress },
    { id: 'task-3', key: 'AS-103', projectId: 'agile-software', storyId: 'story-3', sprintId: 'sprint-1', title: 'Review project requirements', description: 'Review and confirm project requirements.', assigneeId: null, status: TASK_STATUS_LABELS.todo },
    { id: 'task-4', key: 'AS-104', projectId: 'agile-software', storyId: 'story-1', sprintId: null, title: 'Prepare team onboarding notes', description: 'Collect onboarding information for new members.', assigneeId: 'student-3', status: TASK_STATUS_LABELS.todo },
  ],
}

function readBoard(): StoredTaskData {
  const stored = localStorage.getItem(storageKey)
  if (!stored) return { tasks: boardFixture.tasks.map((task) => ({ ...task })), sprints: boardFixture.sprints.map((sprint) => ({ ...sprint })) }
  return JSON.parse(stored) as StoredTaskData
}

function saveBoard(board: StoredTaskData) {
  localStorage.setItem(storageKey, JSON.stringify(board))
}

async function withBoard<T>(work: (board: StoredTaskData) => T): Promise<ApiResult<T>> {
  try {
    return { data: work(readBoard()), error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to update task data.' }
  }
}

export async function getTaskBoard(projectId: string): Promise<ApiResult<TaskBoard>> {
  try {
    const [boardResult, teamResult] = await Promise.all([
      withBoard((board) => board),
      getProjectTeamAssignment(),
    ])
    if (boardResult.error || !boardResult.data) return { data: null, error: boardResult.error ?? 'Unable to load tasks.' }
    if (teamResult.error || !teamResult.data) return { data: null, error: teamResult.error ?? 'Unable to load assignees.' }
    const teamMembers = teamResult.data.assignedTeam?.members ?? []
    return {
      data: {
        tasks: boardResult.data.tasks.filter((task) => task.projectId === projectId),
        sprints: boardResult.data.sprints.filter((sprint) => sprint.projectId === projectId),
        assignees: teamMembers.map(({ id, name, email }) => ({ id, name, email })),
      },
      error: null,
    }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unable to load the task board.' }
  }
}

export async function createTask(input: Omit<TaskItem, 'id' | 'key' | 'sprintId' | 'status'>): Promise<ApiResult<TaskItem>> {
  const workspaceResult = await getWorkspaceContext(input.projectId)
  if (workspaceResult.error || !workspaceResult.data) {
    return { data: null, error: workspaceResult.error ?? 'Unable to load project metadata.' }
  }
  const projectCode = workspaceResult.data.project.code
  return withBoard((board) => {
    const sequence = board.tasks.reduce((max, task) => Math.max(max, Number(task.key.split('-').at(-1)) || 0), 100)
    const activeSprint = board.sprints.find((sprint) => sprint.projectId === input.projectId && sprint.status === SPRINT_STATUS_LABELS.active)
    const task: TaskItem = {
      ...input,
      id: crypto.randomUUID(),
      key: `${projectCode}-${sequence + 1}`,
      sprintId: activeSprint?.id ?? null,
      status: TASK_STATUS_LABELS.todo,
    }
    board.tasks = [...board.tasks, task]
    saveBoard(board)
    return task
  })
}

export async function updateTask(task: TaskItem): Promise<ApiResult<TaskItem>> {
  return withBoard((board) => {
    if (!board.tasks.some((item) => item.id === task.id)) throw new Error('The selected task could not be found.')
    board.tasks = board.tasks.map((item) => item.id === task.id ? task : item)
    saveBoard(board)
    return task
  })
}

export async function cycleTaskStatus(taskId: string): Promise<ApiResult<TaskItem>> {
  return withBoard((board) => {
    const task = board.tasks.find((item) => item.id === taskId)
    if (!task) throw new Error('The selected task could not be found.')
    const statuses: TaskStatus[] = [TASK_STATUS_LABELS.todo, TASK_STATUS_LABELS.inProgress, TASK_STATUS_LABELS.complete]
    const index = statuses.indexOf(task.status)
    const updated = { ...task, status: statuses[(index + 1) % statuses.length] }
    board.tasks = board.tasks.map((item) => item.id === taskId ? updated : item)
    saveBoard(board)
    return updated
  })
}

export async function completeSprint(sprintId: string): Promise<ApiResult<Sprint>> {
  return withBoard((board) => {
    const sprint = board.sprints.find((item) => item.id === sprintId && item.status === SPRINT_STATUS_LABELS.active)
    if (!sprint) throw new Error('The active sprint could not be found.')
    const completed = { ...sprint, status: SPRINT_STATUS_LABELS.completed }
    board.sprints = board.sprints.map((item) => item.id === sprintId ? completed : item)
    saveBoard(board)
    return completed
  })
}

export async function createSprint(projectId: string, input: { name: string; goal: string; startsAt: string; endsAt: string }): Promise<ApiResult<Sprint>> {
  return withBoard((board) => {
    if (board.sprints.some((sprint) => sprint.projectId === projectId && sprint.status === SPRINT_STATUS_LABELS.planned)) {
      throw new Error('Start or complete the planned sprint before creating another.')
    }
    const startDate = new Date(`${input.startsAt}T00:00:00`)
    const endDate = new Date(`${input.endsAt}T00:00:00`)
    if (!input.name.trim()) throw new Error('A sprint name is required.')
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new Error('Enter valid sprint start and end dates.')
    }
    if (endDate < startDate) {
      throw new Error('The sprint end date must be on or after its start date.')
    }
    const projectSprints = board.sprints.filter((sprint) => sprint.projectId === projectId)
    const number = projectSprints.reduce((highest, sprint) => Math.max(highest, sprint.number), 0) + 1
    const sprint: Sprint = {
      id: crypto.randomUUID(),
      projectId,
      number,
      name: input.name.trim(),
      status: SPRINT_STATUS_LABELS.planned,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      goal: input.goal.trim(),
    }
    board.sprints = [...board.sprints, sprint]
    saveBoard(board)
    return sprint
  })
}

export async function startSprint(sprintId: string, selectedTaskIds: string[]): Promise<ApiResult<Sprint>> {
  return withBoard((board) => {
    if (board.sprints.some((sprint) => sprint.status === SPRINT_STATUS_LABELS.active)) {
      throw new Error('Complete the active sprint before starting another.')
    }
    const sprint = board.sprints.find((item) => item.id === sprintId && item.status === SPRINT_STATUS_LABELS.planned)
    if (!sprint) throw new Error('The planned sprint could not be found.')
    const selected = new Set(selectedTaskIds)
    board.tasks = board.tasks.map((task) => {
      if (task.sprintId === sprintId) return { ...task, sprintId: selected.has(task.id) ? sprintId : null }
      return selected.has(task.id) && task.projectId === sprint.projectId ? { ...task, sprintId } : task
    })
    const active = { ...sprint, status: SPRINT_STATUS_LABELS.active }
    board.sprints = board.sprints.map((item) => item.id === sprintId ? active : item)
    saveBoard(board)
    return active
  })
}

export async function completeSprintAndMoveTasks(sprintId: string, targetSprintId: string | null): Promise<ApiResult<Sprint>> {
  return withBoard((board) => {
    const sprint = board.sprints.find((item) => item.id === sprintId && item.status === SPRINT_STATUS_LABELS.active)
    if (!sprint) throw new Error('The active sprint could not be found.')
    if (targetSprintId && !board.sprints.some((item) => item.id === targetSprintId && item.projectId === sprint.projectId && item.status === SPRINT_STATUS_LABELS.planned)) {
      throw new Error('The selected destination sprint is no longer available.')
    }
    const completed = { ...sprint, status: SPRINT_STATUS_LABELS.completed }
    board.sprints = board.sprints.map((item) => item.id === sprintId ? completed : item)
    board.tasks = board.tasks.map((task) => task.sprintId === sprintId && task.status !== TASK_STATUS_LABELS.complete
      ? { ...task, sprintId: targetSprintId }
      : task)
    saveBoard(board)
    return completed
  })
}

export async function createNextSprint(projectId: string, goal: string): Promise<ApiResult<Sprint>> {
  return withBoard((board) => {
    if (board.sprints.some((sprint) => sprint.projectId === projectId && sprint.status === SPRINT_STATUS_LABELS.planned)) {
      throw new Error('Start or complete the planned sprint before creating another.')
    }
    const projectSprints = board.sprints.filter((sprint) => sprint.projectId === projectId)
    const previous = projectSprints.reduce<Sprint | null>((latest, sprint) => !latest || sprint.number > latest.number ? sprint : latest, null)
    const number = (previous?.number ?? 0) + 1
    const startDate = previous ? new Date(`${previous.endsAt}T00:00:00`) : new Date()
    startDate.setDate(startDate.getDate() + 1)
    const endDate = new Date(startDate)
    endDate.setDate(endDate.getDate() + 13)
    const next: Sprint = {
      id: crypto.randomUUID(),
      projectId,
      number,
      name: `Sprint ${number}`,
      status: SPRINT_STATUS_LABELS.planned,
      startsAt: startDate.toISOString().slice(0, 10),
      endsAt: endDate.toISOString().slice(0, 10),
      goal: goal.trim(),
    }
    board.sprints = [...board.sprints, next]
    saveBoard(board)
    return next
  })
}
