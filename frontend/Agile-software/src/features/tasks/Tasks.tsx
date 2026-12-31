// Task board loads API state, derives filters/counts, and coordinates sprint/task mutations.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, CalendarDays, CircleDot, Info, UserRound } from 'lucide-react'
import { api, label, priorities, type Person, type Priority } from '../../api/workspace'
import { AssignmentDialog, CompleteSprintDialog } from './LeaderDialogs'
import SprintTaskPicker from './SprintTaskPicker'
import { sprintSelection } from './sprintSelection'
import { confirmProgress } from './confirmProgress'
import { assignTask, createSprint, getTaskBoard, SPRINT_STATUS_LABELS, startSprint, TASK_STATUS_LABELS, moveTaskTo, saveStudentTask, isAvailableTask, type StudentTaskAction } from '../../api/tasksApi'
import { sprintDates } from '../../utils/sprintDates'
import { getSession } from '../../api/auth'
import { getStories } from '../../api/storiesApi'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import { workspaceLabels } from '../../config/workspaceLabels'
import './MoveTaskModal.css'
import { BacklogTable, NoActiveSprint } from './LeaderBacklog'
import PriorityCell from './PriorityCell'
import { leaderTaskActions, showLeaderBacklog } from './leaderBacklogModel'
import type { AssigneeOption, ProjectMetadata, Sprint, TaskItem } from '../../types'

type TaskScope = 'all' | 'sprint' | 'backlog' | 'planned'

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')
}

function statusClass(status: string) {
  return `task-status-${status.toLowerCase().replace(/\s+/g, '-')}`
}

function statusLabel(status: TaskItem['status']) {
  return status === TASK_STATUS_LABELS.complete ? 'Done' : status
}

function TaskDetailsPanel({ task, assignees, sprint, story, onClose, onMove, onPriority, children }: {
  task: TaskItem
  assignees: AssigneeOption[]
  sprint: Sprint | null
  story?: { id: string; key: string; title: string }
  onClose: () => void
  children: React.ReactNode
  onMove?: () => void
  onPriority?: (priority: Priority) => void
}) {
  const assignee = assignees.find((item) => item.id === task.assigneeId)
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
    panel.current?.scrollIntoView({ block: 'nearest' })
  }, [task.id])

  return (
    <SectionErrorBoundary section="Task details">
      <aside ref={panel} tabIndex={-1} className="panel-card task-details-panel"
        aria-labelledby="task-details-title"
        onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}>
        <header className="drawer-header">
          <div>
            <span className="task-key-button">{task.key}</span>
            <h2 id="task-details-title">{task.title}</h2>
            <span className={`task-status-pill ${statusClass(task.status)}`}>
              <CircleDot size={13} />{statusLabel(task.status)}
            </span>
          </div>
          <button type="button" className="icon-button" aria-label="Close task details" onClick={onClose}>×</button>
        </header>
        <div className="task-details-body">
          <section>
            <h3>Description</h3>
            <p>{task.description || 'No description has been added.'}</p>
          </section>
          <dl className="task-detail-meta">
            <div>
              <dt>Assignee</dt>
              <dd>{assignee ? <span className="task-assignee">
                <span className="avatar avatar-small">{initials(assignee.name)}</span>{assignee.name}
              </span> : 'Unassigned'}</dd>
            </div>
            <div><dt>Priority</dt><dd>
              {onPriority && task.priority ? <select className="text-input" aria-label="Task priority" value={task.priority}
                onChange={(e) => onPriority(e.target.value as Priority)}>
                {priorities.map((value) => <option key={value} value={value}>{label(value)}</option>)}
              </select> : label(task.priority ?? 'Unknown')}
            </dd></div>
            {task.dueDate && <div><dt>Due date</dt><dd>{task.dueDate}</dd></div>}
            <div><dt>Sprint</dt><dd>{sprint?.name ?? 'Project backlog'}</dd></div>
            <div>
              <dt>User story</dt>
              <dd>{story ? (
                <Link to={`?project=${encodeURIComponent(task.projectId)}&tab=user-stories&storyId=${encodeURIComponent(story.id)}`}>{story.key} · {story.title}</Link>
              ) : 'Not linked'}</dd>
            </div>
          </dl>
          {task.status === TASK_STATUS_LABELS.complete && <small className="muted">Done · This task is read-only.</small>}
          <div className="task-detail-actions">
            {children}
            {onMove && <button type="button" className="button button-secondary task-move-action" onClick={onMove}><ArrowRight size={14} />Move task</button>}
          </div>
        </div>
      </aside>
    </SectionErrorBoundary>
  )
}

interface SprintForm {
  name: string; goal: string; startsAt: string; endsAt: string
  addTaskIds: string[]; removeTaskIds: string[]
}

function SprintModal({ project, sprint, tasks, onClose, onSave }: {
  tasks: TaskItem[]
  sprint?: Sprint
  project: ProjectMetadata
  onClose: () => void
  onSave: (sprint: SprintForm) => Promise<void>
}) {
  const [toggled, setToggled] = useState(() => new Set<string>())
  const selection = sprint ? sprintSelection(tasks, sprint.id, toggled) : null
  function toggle(id: string) {
    setToggled((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const today = new Date()
  const endDate = new Date(today)
  endDate.setDate(endDate.getDate() + 14)
  const toInputDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const [name, setName] = useState(sprint?.name ?? '')
  const [goal, setGoal] = useState(sprint?.goal ?? '')
  const [startsAt, setStartsAt] = useState(sprint?.startsAt ?? toInputDate(today))
  const [endsAt, setEndsAt] = useState(sprint?.endsAt ?? toInputDate(endDate))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || selection?.overLimit || !name.trim()) return
    setBusy(true)
    setError('')
    try {
      await onSave({
        name: name.trim(), goal: goal.trim(), startsAt, endsAt,
        addTaskIds: selection?.addTaskIds ?? [], removeTaskIds: selection?.removeTaskIds ?? [],
      })
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save the sprint.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Sprint dialog">
      {/* The form captures configurable sprint metadata; the API validates dates and generates its sequence number. */}
      <Modal busy={busy} className={sprint ? 'sprint-edit' : undefined} title={sprint ? 'Edit sprint' : 'Create sprint'} subtitle={`${project.title} · project team`} onClose={onClose} labelledBy="tasks-create-sprint-title">
        <form className="modal-body" onSubmit={(event) => void submit(event)}>
          <label className="field-label" htmlFor="tasks-sprint-name">Sprint name <span className="required-mark">*</span></label>
          <input id="tasks-sprint-name" className="text-input" value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} />
          <label className="field-label" htmlFor="tasks-sprint-goal">Sprint goal</label>
          <textarea id="tasks-sprint-goal" className="text-input task-description-input" value={goal} onChange={(event) => setGoal(event.target.value)} rows={sprint ? 2 : 3} maxLength={1000} />
          <div className="sprint-date-fields"><label className="field-label" htmlFor="tasks-sprint-start">Start date<input id="tasks-sprint-start" className="text-input" type="date" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required={!sprint || !!sprint.startsAt} /></label><label className="field-label" htmlFor="tasks-sprint-end">End date<input id="tasks-sprint-end" className="text-input" type="date" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} min={startsAt} required={!sprint || !!sprint.endsAt} /></label></div>
          {selection && <SprintTaskPicker selection={selection} disabled={busy} onToggle={toggle}/>}
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={busy || !name.trim() || selection?.overLimit}>{busy ? 'Saving…' : sprint ? 'Save changes' : 'Create sprint'}</button></footer>
        </form>
      </Modal>
    </SectionErrorBoundary>
  )
}

function StartSprintModal({ sprint, projectTitle, tasks, assignees, onClose, onConfirm }: {
  sprint: Sprint
  projectTitle: string
  tasks: TaskItem[]
  assignees: AssigneeOption[]
  onClose: () => void
  onConfirm: () => Promise<void>
}) {
  const selected = tasks.filter((task) => task.sprintId === sprint.id || task.sprintId === null)
  const assignedCount = selected.filter((task) => assignees.some((assignee) => assignee.id === task.assigneeId)).length
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to start the sprint.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Start sprint confirmation">
      {/* Confirmation summarizes the current selection before the planned sprint is activated. */}
      <Modal busy={busy} title={`Start ${sprint.name}?`} subtitle={projectTitle} onClose={onClose} labelledBy="tasks-start-sprint-title">
        <div className="modal-body">
          <div className="sprint-confirmation-summary"><strong>{sprintDates(sprint.startsAt, sprint.endsAt)}</strong><p>Sprint goal</p><span>{sprint.goal || 'No sprint goal has been set.'}</span><div className="sprint-confirmation-counts"><span>{selected.length} selected</span><span>{assignedCount} assigned</span><span>{selected.length - assignedCount} unassigned</span></div></div>
          <p className="muted">Starting this sprint makes the selected work active. Unselected tasks remain in the project backlog.</p>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="button button-primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Starting...' : 'Start sprint'}</button></footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

function MoveTaskModal({ task, current, destinations, onClose, onConfirm }: {
  task: TaskItem
  current: string
  destinations: Array<{ id: string | null; label: string; hint: string }>
  onClose: () => void
  onConfirm: (destinationId: string | null) => Promise<void>
}) {
  const [destination, setDestination] = useState(destinations[0]?.id ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    setBusy(true)
    setError('')
    try {
      await onConfirm(destination)
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to move the task.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <SectionErrorBoundary section="Move task dialog">
      <Modal busy={busy} title="Move task" subtitle={`${task.key} · ${task.title}`} onClose={onClose} labelledBy="tasks-move-title" className="move-task-modal">
        <div className="modal-body">
          <div className="move-current"><span>Current location</span><strong>{current}</strong></div>
          <fieldset className="move-options">
            <legend>Move to</legend>
            {destinations.map((item) => (
              <label className={destination === item.id ? 'selected' : ''} key={item.id ?? 'backlog'}>
                <input type="radio" name="task-move-destination" checked={destination === item.id} onChange={() => setDestination(item.id)} />
                <span><strong>{item.label}</strong><small>{item.hint}</small></span>
              </label>
            ))}
            {!destinations.length && <p>No other location yet. Plan a sprint first.</p>}
          </fieldset>
          <p className="move-note"><Info size={18} />The assignee and task status will stay the same.</p>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer">
            <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
            <button type="button" className="button button-primary" disabled={busy || !destinations.length} onClick={() => void submit()}>{busy ? 'Moving...' : 'Move task'}</button>
          </footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

function TaskTable({ tasks, assignees, selectedId, onOpen }: {
  selectedId?: string
  tasks: TaskItem[]
  assignees: AssigneeOption[]
  onOpen: (task: TaskItem) => void
}) {
  const assigneeById = new Map(assignees.map((assignee) => [assignee.id, assignee]))
  return (
    <SectionErrorBoundary section="Tasks table">
      <div className="table-scroll" role="region" aria-label="Tasks" tabIndex={0}>
        <table className="data-table task-data-table">
          <thead><tr><th>Key</th><th>Task</th>{!selectedId && <th>Assignee</th>}<th>Status</th><th>Priority</th><th>Sprint</th></tr></thead>
          <tbody>
            {tasks.map((task) => {
              const assignee = task.assigneeId ? assigneeById.get(task.assigneeId) : undefined
              return (
                <tr key={task.id} aria-current={task.id === selectedId ? "true" : undefined}>
                  <td data-label="Key"><button type="button" className="task-key-button" onClick={() => onOpen(task)}>{task.key}</button></td>
                  <td data-label="Task"><button type="button" className="task-title-button" onClick={() => onOpen(task)}><strong>{task.title}</strong>{!selectedId && <small>{task.description}</small>}</button></td>
                  {!selectedId && <td data-label="Assignee">{assignee ? <span className="task-assignee"><span className="avatar avatar-small">{initials(assignee.name)}</span><span>{assignee.name}</span></span> : <span className="task-unassigned"><UserRound size={14} />Unassigned</span>}</td>}
                  <td data-label="Status"><span className={`task-status-pill ${statusClass(task.status)}`}>{statusLabel(task.status)}</span></td>
                  <PriorityCell priority={task.priority} />
                  <td data-label="Sprint">{task.sprintName ?? 'Backlog'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!tasks.length && <p className="empty-state roomy">No tasks match the selected filters.</p>}
      </div>
    </SectionErrorBoundary>
  )
}

export default function Tasks({ project, teamName, canManage, members, leader = false }: { members: Person[]; leader?: boolean; canManage: boolean; project: ProjectMetadata; teamName?: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const projectParams = { project: project.id }
  const actor = getSession()?.user.id
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null)
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [sprints, setSprints] = useState<Sprint[]>([])
  const [assignees, setAssignees] = useState<AssigneeOption[]>([])
  const [stories, setStories] = useState<Array<{ id: string; key: string; title: string }>>([])
  const [requestedScope, setScope] = useState<TaskScope>('sprint')
  const lastTrigger = useRef<HTMLElement | null>(null)
  const [query, setQuery] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('all')
  const [movingTask, setMovingTask] = useState<TaskItem | null>(null)
  const [sprintEditor, setSprintEditor] = useState<Sprint | 'new' | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [planId, setPlanId] = useState('')
  const [startingSprint, setStartingSprint] = useState(false)
  // Keep unsaved backlog choices separate from tasks already allocated on the server.
  const [choices, setChoices] = useState<Record<string, string[]>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const selectedTask = tasks.find((task) => task.id === searchParams.get('task')) ?? null

  const reload = useCallback(async (message = '') => {
    setLoading(true)
    const result = await getTaskBoard(project.id)
    setLoading(false)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to load tasks.')
      return
    }
    setError(message)
    setTasks(result.data.tasks)
    setSprints(result.data.sprints)
    window.dispatchEvent(new CustomEvent('agile-task-board-updated'))
    setAssignees(result.data.assignees)
  }, [project.id])

  useEffect(() => {
    let active = true
    void Promise.all([getTaskBoard(project.id), getStories(project.id)]).then(([result, storyResult]) => {
      if (!active) return
      setLoading(false)
      if (result.error || !result.data) {
        setError(result.error ?? 'Unable to load tasks.')
        return
      }
      setTasks(result.data.tasks)
      setSprints(result.data.sprints)
      setAssignees(result.data.assignees)
      if (storyResult.data) setStories(storyResult.data.map(({ id, key, title }) => ({ id, key, title })))
    })
    return () => { active = false }
  }, [project.id])

  const activeSprint = sprints.find((sprint) => sprint.status === SPRINT_STATUS_LABELS.active) ?? null
  const plans = sprints.filter((sprint) => sprint.status === SPRINT_STATUS_LABELS.planned)
  const plannedSprint = plans.find((plan) => plan.id === planId) ?? plans[0] ?? null
  // Links from the dashboard can point to a task outside the current sprint.
  let scope: TaskScope = ((requestedScope === 'sprint' && !activeSprint) || (requestedScope === 'planned' && !plannedSprint)) ? 'all' : requestedScope
  if (selectedTask && scope !== 'planned' && scope !== 'all') {
    if (selectedTask.sprintId === null) scope = 'backlog'
    else if (selectedTask.sprintId === plannedSprint?.id) scope = 'planned'
    else scope = selectedTask.sprintId === activeSprint?.id ? 'sprint' : 'all'
  }
  const showPlanning = !!plannedSprint && scope === 'planned'
  const displayedSprint = showPlanning ? plannedSprint : activeSprint ?? plannedSprint
  const sprintTasks = tasks.filter((task) => task.sprintId === activeSprint?.id)
  const backlogTasks = tasks.filter((task) => task.sprintId === null)
  const visibleScope = scope === 'all' ? tasks : scope === 'sprint' && activeSprint ? sprintTasks : backlogTasks
  const todoCount = sprintTasks.filter((task) => task.status === TASK_STATUS_LABELS.todo).length
  const completionCount = sprintTasks.filter((task) => task.status === TASK_STATUS_LABELS.complete).length
  const inProgressCount = sprintTasks.length - todoCount - completionCount
  const progress = sprintTasks.length ? Math.min(100, Math.max(0, Math.round(completionCount / sprintTasks.length * 100))) : 0
  const usedAssigneeIds = new Set(tasks.flatMap((task) => task.assigneeId ? [task.assigneeId] : []))
  const visibleAssignees = assignees.filter((assignee) => usedAssigneeIds.has(assignee.id))
  const filteredTasks = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return visibleScope.filter((task) => {
      const matchesQuery = `${task.key} ${task.title} ${task.description}`.toLowerCase().includes(normalized)
      const matchesAssignee = assigneeFilter === 'all'
        || (assigneeFilter === 'unassigned' ? task.assigneeId === null : task.assigneeId === assigneeFilter)
      return matchesQuery && matchesAssignee
    })
  }, [assigneeFilter, query, visibleScope])
  const planningTasks = tasks.filter((task) => (task.status !== TASK_STATUS_LABELS.complete && task.sprintId === null && canManage) || task.sprintId === plannedSprint?.id)
  const selectedTaskIds = plannedSprint ? planningTasks.filter((task) =>
    task.sprintId === plannedSprint.id || choices[plannedSprint.id]?.includes(task.id)).map((task) => task.id) : []
  const filteredPlanningTasks = planningTasks.filter((task) => `${task.key} ${task.title} ${task.description}`.toLowerCase().includes(query.trim().toLowerCase()))

  function openTask(task: TaskItem) {
    setNotice(null)
    lastTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSearchParams({ ...projectParams, tab: 'tasks', task: task.id }, { replace: !!selectedTask })
  }

  function closeTaskDetails() {
    setNotice(null)
    setScope(scope)
    setSearchParams({ ...projectParams, tab: 'tasks' }, { replace: true })
    requestAnimationFrame(() => lastTrigger.current?.focus())
  }

  function switchScope(next: TaskScope) {
    setNotice(null)
    if (selectedTask) setSearchParams({ ...projectParams, tab: 'tasks' }, { replace: true })
    setScope(next)
  }

  async function manage(action: () => Promise<unknown>) {
    if (!canManage || saving || loading) return
    setNotice(null)
    setSaving(true)
    let message = ''
    try {
      await action()
    } catch (reason) {
      message = reason instanceof Error ? reason.message : 'Unable to save changes.'
    } finally {
      setAssigning(false)
      setCompleting(false)
      await reload(message)
      setSaving(false)
    }
  }

  async function progressTask(task: TaskItem, action: StudentTaskAction) {
    if (!actor || !canManage || saving || loading || task.status === TASK_STATUS_LABELS.complete) return
    if (action.kind === 'status' && (actor !== task.assigneeId || !confirmProgress(action.status))) return
    setError('')
    setNotice({ id: task.id, text: 'Saving…' })
    setSaving(true)
    try {
      const result = await saveStudentTask(project.id, task.id, actor, action)
      const saved = result.data
      if (result.error || !saved || saved.id !== task.id || saved.projectId !== project.id ||
          (action.kind === 'status' && saved.status !== action.status)) {
        const message = result.error || 'Could not confirm the update. Check the refreshed task.'
        setNotice({ id: task.id, text: message })
        await reload(message)
        return
      }
      // Use the confirmed response immediately. A separate board request may be stale or fail.
      setTasks((rows) => rows.map((row) => row.id === saved.id ? saved : row))
      setNotice({ id: task.id, text: saved.key + ' · ' + statusLabel(saved.status) + ' saved' })
      window.dispatchEvent(new CustomEvent('agile-task-board-updated'))
      if (action.kind === 'claim') await reload()
    } finally {
      setSaving(false)
    }
  }

  async function moveTask(task: TaskItem, destination: string | null) {
    try {
      await moveTaskTo(task, destination)
      await reload()
    } catch (reason) {
      await reload(reason instanceof Error ? reason.message : 'Unable to move the task.')
    }
  }

  async function saveSprint({ addTaskIds, removeTaskIds, ...input }: SprintForm) {
    if (sprintEditor && sprintEditor !== 'new') {
      const changes = {
        ...(addTaskIds.length > 0 && { addTaskIds }),
        ...(removeTaskIds.length > 0 && { removeTaskIds }),
        ...(input.name !== sprintEditor.name && { name: input.name }),
        ...(input.goal !== sprintEditor.goal && { goal: input.goal }),
        ...(input.startsAt !== sprintEditor.startsAt && { plannedStartDate: input.startsAt }),
        ...(input.endsAt !== sprintEditor.endsAt && { plannedEndDate: input.endsAt }),
      }
      if (Object.keys(changes).length) {
        await api.updateSprint(project.id, sprintEditor.id, changes)
        // A previously checked planning row must not silently re-add a removed task on start.
        const touched = new Set([...addTaskIds, ...removeTaskIds])
        if (touched.size) setChoices((previous) => Object.fromEntries(
          Object.entries(previous).map(([id, ids]) => [id, ids.filter((taskId) => !touched.has(taskId))]),
        ))
        await reload()
      }
      return
    }
    const result = await createSprint(project.id, input)
    if (result.error || !result.data) throw new Error(result.error ?? 'Unable to create the sprint.')
    setPlanId(result.data.id)
    await reload()
    switchScope('planned')
  }

  async function beginSprint() {
    if (!plannedSprint) return
    const result = await startSprint(plannedSprint, selectedTaskIds, tasks)
    if (result.error || !result.data) {
      await reload(result.error ?? 'Unable to start the sprint.')
      return
    }
    switchScope('sprint')
    await reload()
  }

  function togglePlannedTask(taskId: string) {
    if (!plannedSprint) return
    const plan = plannedSprint.id
    setChoices((previous) => {
      const ids = previous[plan] ?? []
      return { ...previous, [plan]: ids.includes(taskId) ? ids.filter((id) => id !== taskId) : [...ids, taskId] }
    })
  }

  const selectedSprintLabel = activeSprint && `${activeSprint.name} (${sprintTasks.length})`
  const taskSprint = selectedTask ? sprints.find((sprint) => sprint.id === selectedTask.sprintId) ?? null : null
  const taskStory = selectedTask?.storyId ? stories.find((story) => story.id === selectedTask.storyId) : undefined
  const moveDestinations = [
    ...(movingTask?.sprintId ? [{ id: null, label: 'Project backlog', hint: 'Return this task to the unscheduled work list.' }] : []),
    ...sprints.filter((sprint) => sprint.status !== SPRINT_STATUS_LABELS.completed && sprint.id !== movingTask?.sprintId)
      .map((sprint) => ({ id: sprint.id, label: sprint.name, hint: sprint.status === SPRINT_STATUS_LABELS.planned ? 'Next planned sprint' : 'Current sprint' })),
  ]

  const { editable, canMove, canUpdateStatus } = leaderTaskActions(
    canManage && !saving && !loading, actor, selectedTask?.assigneeId,
    selectedTask?.status === TASK_STATUS_LABELS.complete || taskSprint?.status === 'Completed',
  )
  const leaderBacklog = !tasks.some((task) => task.sprintId) && showLeaderBacklog({ leader, loading, failed: !!error, taskCount: tasks.length, hasOpenSprint: !!(activeSprint || plannedSprint) })

  return (
    <SectionErrorBoundary section="Tasks feature">
      <div className="task-management-page">
        {/* A compact header leaves room for the task panel while inspecting work. */}
        {selectedTask && !showPlanning ? (
          <header className="task-panel-heading">
            <h2>Tasks</h2>
            <span className={`sprint-state-badge${taskSprint?.status === SPRINT_STATUS_LABELS.active ? ' active' : ''}`}>
              {taskSprint ? `${taskSprint.name} · ${taskSprint.status}` : 'Project backlog'}
            </span>
          </header>
        ) : leaderBacklog ? (
          <NoActiveSprint canCreate={canManage} onCreate={() => setSprintEditor('new')} />
        ) : (
          <section className="panel-card sprint-summary-card">
            <div className="sprint-summary-top">
              <div className="sprint-title-lockup">
                <span className="sprint-icon"><CalendarDays size={19} /></span>
                <div><p className="eyebrow">{displayedSprint?.status === SPRINT_STATUS_LABELS.active ? 'CURRENT SPRINT' : displayedSprint ? 'PLANNED SPRINT' : 'SPRINT PLANNING'}</p><h2>{displayedSprint?.name ?? 'No sprint planned'}</h2></div>
              </div>
              <div className="sprint-summary-actions">
                {displayedSprint && <span className={`sprint-state-badge${displayedSprint.status === SPRINT_STATUS_LABELS.active ? ' active' : ''}`}>{displayedSprint.status}</span>}
                {showPlanning && plans.length > 1 && <select aria-label="Planned sprint" className="text-input"
                  value={plannedSprint.id} onChange={(e) => { setPlanId(e.target.value); switchScope('planned') }}>
                  {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                </select>}
                {canManage && displayedSprint && <button type="button" className="button button-secondary" disabled={loading || saving}
                  onClick={() => setSprintEditor(displayedSprint)}>Edit sprint</button>}
                {canManage && activeSprint && !showPlanning && <button type="button" className="button button-secondary"
                  disabled={loading || saving} onClick={() => setCompleting(true)}>Complete sprint</button>}
                {showPlanning && <button type="button" className="button button-secondary" onClick={() => switchScope('all')}>All tasks</button>}
                {canManage && showPlanning && <button type="button" className="button button-primary" disabled={saving || loading || completionCount < sprintTasks.length} onClick={() => setStartingSprint(true)}>Start sprint</button>}
                {!showPlanning && plannedSprint && <button type="button" className="button button-secondary" onClick={() => switchScope('planned')}>{canManage ? 'Plan' : 'View'} {plannedSprint.name}</button>}
                {canManage && !loading && !saving && <button type="button" className="button button-primary" onClick={() => setSprintEditor('new')}>Create sprint</button>}
              </div>
            </div>
            {displayedSprint ? (
              <>
                <div className="sprint-summary-meta">
                  <span><CalendarDays size={14} />{sprintDates(displayedSprint.startsAt, displayedSprint.endsAt)}{teamName && <strong>{teamName}</strong>}</span>
                  <span>{displayedSprint.goal || 'No sprint goal has been set.'}</span>
                </div>
                {displayedSprint.status === SPRINT_STATUS_LABELS.active && <>
                  <div className="sprint-progress-copy"><span>{completionCount} of {sprintTasks.length} tasks complete</span><strong>{progress}%</strong></div>
                  <div className="progress-track sprint-progress-track" role="progressbar" aria-label="Sprint completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><i style={{ width: `${progress}%` }} /></div>
                  <div className="sprint-counts" role="status" aria-label="Sprint task counts">
                    <span className="task-status-pill task-status-to-do">{todoCount} to do</span>
                    <span className="task-status-pill task-status-in-progress">{inProgressCount} in progress</span>
                    <span className="task-status-pill task-status-complete">{completionCount} done</span>
                  </div>
                </>}
                {displayedSprint.status === SPRINT_STATUS_LABELS.planned && activeSprint && <p className="muted sprint-empty-copy">Go to All tasks to complete {activeSprint.name} and move unfinished work. If all tasks are done, starting this sprint closes {activeSprint.name}.</p>}
              </>
            ) : <p className="muted sprint-empty-copy">No active or planned sprint.</p>}
          </section>
        )}

        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className={selectedTask ? 'task-workspace has-selection' : 'task-workspace'}>
          {leaderBacklog ? <BacklogTable tasks={tasks} people={assignees} selectedId={selectedTask?.id} onOpen={openTask} /> : <section className="panel-card task-list-card">
            {/* Planned sprint checkboxes select task IDs; the API applies those assignments only after confirmation. */}
            {showPlanning && plannedSprint ? <>
              <div className="planned-backlog-summary"><div><strong>{plannedSprint.name} backlog</strong>{canManage && <p>Checked tasks go into this sprint. Use Edit sprint to add or remove tasks before starting.</p>}</div><strong>{selectedTaskIds.length} selected</strong></div>
              <div className="table-toolbar task-toolbar"><SearchInput id="tasks-planning-search" value={query} onChange={setQuery} placeholder={workspaceLabels.tasksSearch} /></div>
              {loading ? <p className="empty-state" role="status">Loading tasks...</p> : <div className="table-scroll" role="region" aria-label="Sprint planning backlog" tabIndex={0}>
                <table className="data-table task-data-table planning-task-table">
                  <thead><tr><th><span className="sr-only">Select</span></th><th>Key</th><th>Task</th><th>Assignee</th><th>Priority</th><th>Status</th></tr></thead>
                  <tbody>{filteredPlanningTasks.map((task) => {
                    const assignee = assignees.find((item) => item.id === task.assigneeId)
                    return <tr key={task.id} aria-current={task.id === selectedTask?.id ? "true" : undefined}><td data-label="Select"><input type="checkbox" aria-label={`Add ${task.key} to ${plannedSprint.name}`} disabled={!canManage || !!task.sprintId} checked={selectedTaskIds.includes(task.id)} onChange={() => togglePlannedTask(task.id)} /></td><td data-label="Key"><button type="button" className="task-key-button" onClick={() => openTask(task)}>{task.key}</button></td><td data-label="Task"><button type="button" className="task-title-button" onClick={() => openTask(task)}><strong>{task.title}</strong>{!selectedTask && <small>{task.description}</small>}</button></td><td data-label="Assignee">{assignee?.name ?? <span className="task-unassigned"><UserRound size={14} />Unassigned</span>}</td><PriorityCell priority={task.priority} /><td data-label="Status">{statusLabel(task.status)}</td></tr>
                  })}</tbody>
                </table>
                {!filteredPlanningTasks.length && <p className="empty-state roomy">No backlog tasks are available to plan.</p>}
              </div>}
            </> : <>
              <div className="task-scope-switch" role="group" aria-label="Task scope">
                <button type="button" aria-pressed={scope === 'all'} className={scope === 'all' ? 'active' : ''} onClick={() => switchScope('all')}>All ({tasks.length})</button>
                {activeSprint && <button type="button" aria-pressed={scope === 'sprint'} className={scope === 'sprint' ? 'active' : ''} onClick={() => switchScope('sprint')}>{selectedSprintLabel}</button>}
                <button type="button" aria-pressed={scope === 'backlog'} className={scope === 'backlog' ? 'active' : ''} onClick={() => switchScope('backlog')}>Backlog ({backlogTasks.length})</button>
                {plannedSprint && <button type="button" aria-pressed={scope === 'planned'} className={scope === 'planned' ? 'active' : ''} onClick={() => switchScope('planned')}>{plannedSprint.name} backlog</button>}
              </div>
              <div className="table-toolbar task-toolbar">
                <SearchInput id="tasks-search" value={query} onChange={setQuery} placeholder={workspaceLabels.tasksSearch} />
                <label className="filter-control">
                  <span>Assignee</span>
                  <select aria-label="Filter tasks by assignee" value={assigneeFilter} onChange={(event) => setAssigneeFilter(event.target.value)}>
                    <option value="all">All assignees</option>
                    <option value="unassigned">Unassigned</option>
                    {visibleAssignees.map((assignee) => <option key={assignee.id} value={assignee.id}>{assignee.name}</option>)}
                  </select>
                </label>
              </div>
              {loading ? <p className="empty-state" role="status">Loading tasks...</p> : (
                <TaskTable selectedId={selectedTask?.id} tasks={filteredTasks} assignees={assignees} onOpen={openTask} />
              )}
            </>}
          </section>}
          {selectedTask && (
            <TaskDetailsPanel
              task={selectedTask}
              assignees={assignees}
              sprint={taskSprint}
              story={taskStory}
              onClose={closeTaskDetails}
              onPriority={editable && selectedTask.priority ? (priority) => {
                const previous = selectedTask.priority
                if (previous && priority !== previous) void manage(() => api.setPriority(project.id, selectedTask.id, priority, previous))
              } : undefined}
              onMove={canMove ? () => setMovingTask(selectedTask) : undefined}
            >
              {notice?.id === selectedTask.id && <small className="task-move-action" role="status">{notice.text}</small>}
              {editable && <button type="button" className="button button-secondary" onClick={() => setAssigning(true)}>
                {selectedTask.assigneeId ? 'Reassign task' : 'Assign task'}
              </button>}
              {editable && isAvailableTask(selectedTask) && <button type="button" className="button button-primary" disabled={saving} onClick={() => void progressTask(selectedTask, { kind: 'claim' })}>Claim task</button>}
              {canUpdateStatus && <select className="text-input" aria-label="Update my status" disabled={saving}
                value={selectedTask.status} onChange={(event) => void progressTask(selectedTask, { kind: 'status', previous: selectedTask.status, status: event.target.value as TaskItem['status'] })}>
                {Object.values(TASK_STATUS_LABELS).map((status) => <option key={status} value={status} disabled={status === 'Changes requested'}>{statusLabel(status)}</option>)}
              </select>}
            </TaskDetailsPanel>
          )}
        </div>
        {movingTask && <MoveTaskModal task={movingTask} current={sprints.find((sprint) => sprint.id === movingTask.sprintId)?.name ?? 'Project backlog'} destinations={moveDestinations} onClose={() => setMovingTask(null)} onConfirm={(destinationId) => moveTask(movingTask, destinationId)} />}
        {canManage && assigning && selectedTask && <AssignmentDialog busy={saving} task={selectedTask} members={members}
          current={assignees.find((person) => person.id === selectedTask.assigneeId)?.name}
          onClose={() => setAssigning(false)} onSave={(id) => void manage(() => assignTask(selectedTask, id))} />}
        {canManage && completing && activeSprint && <CompleteSprintDialog busy={saving} sprint={activeSprint} tasks={sprintTasks}
          plans={plans} onClose={() => setCompleting(false)} onSave={(choice) => void manage(async () => {
            await api.completeSprint(project.id, activeSprint.id, choice)
            switchScope('all')
          })} />}
        {canManage && sprintEditor && <SprintModal tasks={tasks} project={project} sprint={sprintEditor === 'new' ? undefined : sprintEditor}
          onClose={() => setSprintEditor(null)} onSave={saveSprint} />}
        {startingSprint && plannedSprint && <StartSprintModal sprint={plannedSprint} projectTitle={project.title} tasks={tasks.filter((task) => selectedTaskIds.includes(task.id))} assignees={assignees} onClose={() => setStartingSprint(false)} onConfirm={beginSprint} />}
      </div>
    </SectionErrorBoundary>
  )
}
