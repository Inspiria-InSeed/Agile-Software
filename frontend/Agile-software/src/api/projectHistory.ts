import { DEMO_USER, getSession } from './auth'
import { boardFixture, initialDocuments, initialTeams, project } from './demoData'
import { readStories, storyStorageKey } from './storiesApi'
import type { ApiResult, Documentation, Sprint, TaskItem, Team, UserStory, WorkspaceActivity } from '../types'

export type Category = 'Project' | 'Team' | 'Story' | 'Task' | 'Sprint' | 'Document'
export interface Update {
  id: string
  category: Category
  title: string
  detail: string
  actor?: string
  at?: string
  taskId?: string
}

interface Board {
  tasks: TaskItem[]
  sprints: Sprint[]
  teams: Team[]
  teamId: string | null
  documents: Documentation[]
  stories: UserStory[]
  history: Update[]
  // A new team is only relevant to this project once it has been assigned.
  teamOrigins: Record<string, Update>
}

const storageKey = 'agile-software-task-board-v3'
const changed = 'agile-project-history-changed'
const sources = new Set([storageKey, storyStorageKey])
const currentStories = () => readStories().filter((story) => story.projectId === project.id)
const label = (item: TaskItem | UserStory) => item.key + ' · ' + item.title
const timestamp = () => new Date().toISOString()
const newUpdate = (category: Category, title: string, detail: string, taskId?: string): Update =>
  ({ id: crypto.getRandomValues(new Uint32Array(4)).join('-'), category, title, detail, taskId })

function actor(board: Board) {
  const user = getSession()?.user
  const preview = import.meta.env.DEV && (!user || user.id === DEMO_USER.id)
    ? new URLSearchParams(window.location.search).get('student') : null
  if (preview) return board.teams.find((t) => t.id === board.teamId)?.members.find((m) => m.id === preview)?.name
  return user?.name
}

function roster(team: Team, old?: Team): Update[] {
  const entries: Update[] = []
  const previous = old?.members ?? []
  for (const m of previous) {
    if (!team.members.some((next) => next.id === m.id)) entries.push(newUpdate('Team', 'Member removed', m.name + ' · ' + team.name))
  }
  for (const m of team.members) {
    if (!previous.some((prev) => prev.id === m.id)) entries.push(newUpdate('Team', 'Member added', m.name + ' · ' + team.name))
  }
  const leader = team.members.find((m) => m.isLeader)
  const former = previous.find((m) => m.isLeader)
  if (leader?.id !== former?.id) {
    if (former) entries.push(newUpdate('Team', 'Leadership ended', former.name + ' · ' + team.name))
    if (leader) entries.push(newUpdate('Team', 'Team leader appointed', leader.name + ' · ' + team.name))
  }
  return entries
}

// Existing demo records have no audit timestamps. Keep them in a separate
// opening group without manufacturing dates, actors or past status transitions.
function startingHistory(board: Board): Update[] {
  const entries = [newUpdate('Project', 'Project created', project.title + ' · ' + project.createdAt)]
  const team = board.teams.find((item) => item.id === board.teamId)
  if (team) {
    entries.push(newUpdate('Team', 'Team created', team.name), newUpdate('Team', 'Team assigned', team.name + ' · 22 Dec'), ...roster(team))
  }
  for (const story of board.stories) entries.push(newUpdate('Story', 'Story added', label(story)))
  for (const sprint of board.sprints) {
    if (sprint.projectId === project.id) entries.push(newUpdate('Sprint', 'Sprint created', sprint.name + ' · ' + sprint.status))
  }
  for (const task of board.tasks) {
    if (task.projectId !== project.id) continue
    const owner = team?.members.find((member) => member.id === task.assigneeId)?.name
    const sprint = board.sprints.find((s) => s.id === task.sprintId)?.name
    const detail = [label(task), task.status, owner, sprint].filter(Boolean).join(' · ')
    entries.push(newUpdate('Task', 'Task created', detail, task.id))
  }
  for (const doc of board.documents) {
    if (doc.project === project.title) entries.push({ ...newUpdate('Document', 'Document uploaded', doc.title + ' · ' + doc.uploadedAt), actor: doc.addedBy })
  }
  entries.push(newUpdate('Project', 'Project status', project.title + ' · ' + project.status))
  return entries
}

function loadBoard() {
  const raw = localStorage.getItem(storageKey)
  const stored = raw == null ? structuredClone(boardFixture) : JSON.parse(raw)
  if (!Array.isArray(stored.tasks) || !Array.isArray(stored.sprints)) throw new Error('Cannot read the existing task board.')
  if (stored.history !== undefined) {
    if (!Array.isArray(stored.history)) throw new Error('Cannot read project history.')
    return { board: stored as Board, initialized: true }
  }
  const board: Board = {
    ...stored, teams: structuredClone(initialTeams), teamId: 'team-alpha',
    documents: structuredClone(initialDocuments), stories: currentStories(), history: [], teamOrigins: {},
  }
  board.history = startingHistory(board)
  return { board, initialized: false }
}

export function readBoard(): Board {
  return loadBoard().board
}

function teamChanges(before: Board, after: Board, entries: Update[], at: string, by?: string) {
  for (const team of after.teams) {
    if (!before.teams.some((t) => t.id === team.id)) {
      after.teamOrigins[team.id] = { ...newUpdate('Team', 'Team created', team.name), at, actor: by }
    }
  }
  const previous = before.teams.find((t) => t.id === before.teamId)
  const current = after.teams.find((t) => t.id === after.teamId)
  if (before.teamId !== after.teamId) {
    if (previous) entries.push(newUpdate('Team', 'Team unassigned', previous.name))
    if (!current) return
    const origin = after.teamOrigins[current.id]
    if (origin && !after.history.some((event) => event.id === origin.id)) entries.push(origin)
    entries.push(newUpdate('Team', 'Team assigned', current.name), ...roster(current))
  } else if (current && previous) {
    if (previous.name !== current.name) entries.push(newUpdate('Team', 'Team renamed', previous.name + ' → ' + current.name))
    entries.push(...roster(current, previous))
  }
}

function workChanges(before: Board, after: Board, claim: boolean): Update[] {
  const entries: Update[] = []
  const oldTasks = new Map(before.tasks.map((task) => [task.id, task]))
  const oldSprints = new Map(before.sprints.map((sprint) => [sprint.id, sprint]))
  const sprintName = (id: string | null) => after.sprints.find((s) => s.id === id)?.name ?? 'Backlog'
  const assignee = (id: string | null) => !id ? 'Unassigned' : after.teams.flatMap((t) => t.members).find((m) => m.id === id)?.name ?? 'Team member'
  for (const sprint of after.sprints) {
    if (sprint.projectId !== project.id) continue
    const old = oldSprints.get(sprint.id)
    if (!old) entries.push(newUpdate('Sprint', 'Sprint created', sprint.name))
    else if (sprint.status !== old.status) {
      entries.push(newUpdate('Sprint', sprint.status === 'Active' ? 'Sprint started' : 'Sprint completed', sprint.name))
    } else if (['name','goal','startsAt','endsAt'].some((key) => old[key as keyof Sprint] !== sprint[key as keyof Sprint])) {
      entries.push(newUpdate('Sprint', 'Sprint updated', sprint.name))
    }
  }
  for (const task of after.tasks) {
    if (task.projectId !== project.id) continue
    const previous = oldTasks.get(task.id)
    function add(title: string, info = '') {
      entries.push(newUpdate('Task', title, label(task) + (info ? ' · ' + info : ''), task.id))
    }
    if (!previous) {
      add('Task created', after.stories.find((s) => s.id === task.storyId)?.key)
      if (task.assigneeId) add('Task assigned', assignee(task.assigneeId))
      if (task.sprintId) add('Task added to sprint', sprintName(task.sprintId))
      continue
    }
    if (previous.title !== task.title) add('Task renamed', 'Previously “' + previous.title + '”')
    if (previous.description !== task.description) add('Task description edited')
    if (previous.dueDate !== task.dueDate) add('Due date changed', (previous.dueDate || 'None') + ' → ' + (task.dueDate || 'None'))
    if (previous.storyId !== task.storyId) add('Linked story changed', after.stories.find((s) => s.id === task.storyId)?.key ?? 'Unlinked')
    if (previous.assigneeId !== task.assigneeId) {
      if (claim) add('Task claimed', assignee(task.assigneeId))
      else add(!task.assigneeId ? 'Task unassigned' : previous.assigneeId ? 'Task reassigned' : 'Task assigned',
        assignee(previous.assigneeId) + ' → ' + assignee(task.assigneeId))
    }
    if (previous.status !== task.status) add('Task status changed', previous.status + ' → ' + task.status)
    if (previous.sprintId !== task.sprintId) add('Task moved', sprintName(previous.sprintId) + ' → ' + sprintName(task.sprintId))
  }
  for (const doc of after.documents) {
    if (doc.project === project.title && !before.documents.some((d) => d.id === doc.id)) {
      entries.push(newUpdate('Document', 'Document uploaded', doc.title))
    }
  }
  return entries
}

function syncStories(board: Board) {
  const stories = currentStories()
  const events: Update[] = []
  for (const story of stories) {
    const previous = board.stories.find((s) => s.id === story.id)
    if (!previous) events.push(newUpdate('Story', 'Story added', label(story)))
    else if (story.key !== previous.key || story.title !== previous.title || story.description !== previous.description) events.push(newUpdate('Story', 'Story edited', label(story)))
  }
  for (const story of board.stories) {
    if (!stories.some((s) => s.id === story.id)) events.push(newUpdate('Story', 'Story removed', label(story)))
  }
  board.stories = stories
  return events
}

// One locked write for state and append-only history. If storage is full, fail
// the entire save. Never evict events to make space or to enforce the card size.
export async function withBoard<T>(work: (board: Board) => T, operation: 'claim' | 'update' | 'sync' = 'update'): Promise<ApiResult<T>> {
  function run(): ApiResult<T> {
    try {
      const { board, initialized } = loadBoard()
      const stories = syncStories(board)
      if (operation === 'sync' && initialized && !stories.length) return { data: work(board), error: null }
      const before = {
        ...board,
        tasks: structuredClone(board.tasks),
        sprints: structuredClone(board.sprints),
        teams: structuredClone(board.teams),
        documents: [...board.documents],
      }
      const by = actor(board)
      const at = timestamp()
      const data = work(board)
      const events = workChanges(before, board, operation === 'claim')
      teamChanges(before, board, events, at, by)
      for (const event of stories) board.history.push({ ...event, at, actor: 'Story list sync' })
      for (const event of events) board.history.push({ ...event, at: event.at ?? at, actor: event.actor ?? by })
      localStorage.setItem(storageKey, JSON.stringify(board))
      window.dispatchEvent(new Event(changed))
      return { data, error: null }
    } catch (error) {
      return { data: null, error: error instanceof Error ? error.message : 'Unable to save project changes.' }
    }
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.locks) return await navigator.locks.request(storageKey, run)
    return run()
  } catch {
    return { data: null, error: 'Unable to access the task board. Please retry.' }
  }
}

export function getHistory(projectId: string, role: string, viewerId: string) {
  if (projectId !== project.id) return []
  const board = readBoard()
  // A team's creation may predate its first project assignment.
  board.history.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''))
  if (role === 'Teacher' || role === 'Team Leader') return board.history
  const visible = new Set(board.tasks
    .filter((t) => t.projectId === projectId && (t.assigneeId === viewerId || (t.assigneeId === null && t.status === 'To do')))
    .map((t) => t.id))
  return board.history.filter((event) => event.category !== 'Story' && (!event.taskId || visible.has(event.taskId)))
}

export const recent = (entries: Update[]) => entries.slice(-6).reverse()

export function currentActivity(projectId: string, role: string, viewerId: string): WorkspaceActivity[] {
  return recent(getHistory(projectId, role, viewerId)).map((entry) => ({
    id: entry.id, title: entry.title, description: entry.detail,
    dateLabel: entry.at ? new Date(entry.at).toLocaleDateString('en-GB') : 'Initial record',
    tone: entry.category === 'Team' ? 'gold' : entry.category === 'Task' ? 'green' : 'blue',
  }))
}

export function watchHistory(refresh: () => void, sync: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || sources.has(event.key)) {
      if (event.key === storyStorageKey) sync()
      else refresh()
    }
  }
  window.addEventListener(changed, refresh)
  window.addEventListener('storage', onStorage)
  window.addEventListener('focus', sync)
  return () => {
    window.removeEventListener(changed, refresh)
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', sync)
  }
}
