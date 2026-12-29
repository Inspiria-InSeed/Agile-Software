// Task board loads API state, derives filters/counts, and coordinates sprint/task mutations.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, CalendarDays, Check, CircleDot, Info, Pencil, UserRound, Users } from 'lucide-react'
import { completeSprintAndMoveTasks, createSprint, cycleTaskStatus, getTaskBoard, SPRINT_STATUS_LABELS, startSprint, TASK_STATUS_LABELS, updateTask } from '../../api/tasksApi'
import { getStories } from '../../api/storiesApi'
import ActionMenu from '../../components/common/ActionMenu'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import { workspaceLabels } from '../../config/workspaceLabels'
import './MoveTaskModal.css'
import type { AssigneeOption, ProjectMetadata, Sprint, TaskItem } from '../../types'

type TaskScope = 'sprint' | 'backlog' | 'planned'

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00`))
}

function statusClass(status: string) {
  return `task-status-${status.toLowerCase().replace(/\s+/g, '-')}`
}

function statusLabel(status: TaskItem['status']) {
  return status === TASK_STATUS_LABELS.complete ? 'Done' : status
}

function TaskEditorModal({ task, projectTitle, onClose, onSave }: {
  task: TaskItem
  projectTitle: string
  onClose: () => void
  onSave: (task: TaskItem) => Promise<void>
}) {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await onSave({ ...task, title: title.trim(), description: description.trim() })
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update the task.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Task details dialog">
      <Modal title="Edit task" subtitle={`${task.key} · ${projectTitle}`} onClose={onClose} labelledBy="tasks-edit-title">
        <form className="modal-body" onSubmit={(event) => void submit(event)}>
          <label className="field-label" htmlFor="tasks-edit-task-title">Task title <span className="required-mark">*</span></label>
          <input id="tasks-edit-task-title" className="text-input" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} autoFocus />
          <label className="field-label" htmlFor="tasks-edit-task-description">Description</label>
          <textarea id="tasks-edit-task-description" className="text-input task-description-input" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} />
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer">
            <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={!title.trim() || busy}>{busy ? 'Saving...' : 'Save changes'}</button>
          </footer>
        </form>
      </Modal>
    </SectionErrorBoundary>
  )
}

function TaskDetailsPanel({ task, assignees, sprint, story, onClose, onEdit, onReassign, onMove }: {
  task: TaskItem
  assignees: AssigneeOption[]
  sprint: Sprint | null
  story?: { id: string; key: string; title: string }
  onClose: () => void
  onEdit: () => void
  onReassign: () => void
  onMove: () => void
}) {
  const assignee = assignees.find((item) => item.id === task.assigneeId)
  const [params] = useSearchParams()
  const student = import.meta.env.DEV ? params.get('student') : null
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
            <div><dt>Sprint</dt><dd>{sprint?.name ?? 'Project backlog'}</dd></div>
            <div>
              <dt>User story</dt>
              <dd>{story ? (
                <Link to={`?tab=user-stories&storyId=${encodeURIComponent(story.id)}${student ? '&student=' + encodeURIComponent(student) : ''}`}>{story.key} · {story.title}</Link>
              ) : 'Not linked'}</dd>
            </div>
          </dl>
          <div className="task-detail-actions">
            <button type="button" className="button button-secondary" onClick={onEdit}><Pencil size={14} />Edit task</button>
            <button type="button" className="button button-secondary" onClick={onReassign}><Users size={14} />{assignee ? 'Reassign' : 'Assign'}</button>
            <button type="button" className="button button-secondary task-move-action" onClick={onMove}><ArrowRight size={14} />Move task</button>
          </div>
        </div>
      </aside>
    </SectionErrorBoundary>
  )
}

function ReassignTaskModal({ task, assignees, onClose, onSave }: {
  task: TaskItem
  assignees: AssigneeOption[]
  onClose: () => void
  onSave: (assigneeId: string | null) => Promise<void>
}) {
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(task.assigneeId ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const currentAssignee = assignees.find((item) => item.id === task.assigneeId)
  const filteredAssignees = assignees.filter((item) => `${item.name} ${item.email}`.toLowerCase().includes(query.trim().toLowerCase()))

  async function submit() {
    setBusy(true)
    setError('')
    try {
      await onSave(selectedId || null)
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to reassign this task.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Reassign task dialog">
      {/* Search and radio selection are scoped to the team members supplied by the task board API. */}
      <Modal title={currentAssignee ? 'Reassign task' : 'Assign task'} subtitle={`${task.key} · ${task.title}`} onClose={onClose} labelledBy="tasks-reassign-title" className="reassign-task-modal">
        <div className="modal-body">
          <div className="current-assignee"><span>Current assignee</span><strong>{currentAssignee ? <><span className="avatar avatar-small">{initials(currentAssignee.name)}</span>{currentAssignee.name}</> : <><UserRound size={16} />Unassigned</>}</strong></div>
          <div className="reassign-search"><SearchInput id="tasks-assignee-search" value={query} onChange={setQuery} placeholder="Search team members" /></div>
          <div className="reassign-list" role="radiogroup" aria-label="Choose a team member">
            {filteredAssignees.map((assignee) => <label className="reassign-option" key={assignee.id}><input type="radio" name="task-assignee" value={assignee.id} checked={selectedId === assignee.id} onChange={() => setSelectedId(assignee.id)} /><span className="avatar avatar-small">{initials(assignee.name)}</span><span>{assignee.name}</span>{task.assigneeId === assignee.id && <small>Current</small>}</label>)}
            <label className="reassign-option"><input type="radio" name="task-assignee" value="" checked={!selectedId} onChange={() => setSelectedId('')} /><UserRound size={15} /><span>Unassigned</span></label>
            {!filteredAssignees.length && <p className="empty-state">No team members match your search.</p>}
          </div>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="button" className="button button-primary" disabled={busy} onClick={() => void submit()}>{busy ? 'Saving...' : 'Assign task'}</button></footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

function CreateSprintModal({ project, onClose, onSave }: {
  project: ProjectMetadata
  onClose: () => void
  onSave: (sprint: { name: string; goal: string; startsAt: string; endsAt: string }) => Promise<void>
}) {
  const today = new Date()
  const endDate = new Date(today)
  endDate.setDate(endDate.getDate() + 14)
  const toInputDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [startsAt, setStartsAt] = useState(toInputDate(today))
  const [endsAt, setEndsAt] = useState(toInputDate(endDate))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave({ name: name.trim(), goal: goal.trim(), startsAt, endsAt })
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create the sprint.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Create sprint dialog">
      {/* The form captures configurable sprint metadata; the API validates dates and generates its sequence number. */}
      <Modal title="Create sprint" subtitle={`${project.title} · project team`} onClose={onClose} labelledBy="tasks-create-sprint-title">
        <form className="modal-body" onSubmit={(event) => void submit(event)}>
          <label className="field-label" htmlFor="tasks-sprint-name">Sprint name <span className="required-mark">*</span></label>
          <input id="tasks-sprint-name" className="text-input" value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
          <label className="field-label" htmlFor="tasks-sprint-goal">Sprint goal</label>
          <textarea id="tasks-sprint-goal" className="text-input task-description-input" value={goal} onChange={(event) => setGoal(event.target.value)} rows={3} />
          <div className="sprint-date-fields"><label className="field-label" htmlFor="tasks-sprint-start">Start date<input id="tasks-sprint-start" className="text-input" type="date" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required /></label><label className="field-label" htmlFor="tasks-sprint-end">End date<input id="tasks-sprint-end" className="text-input" type="date" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required /></label></div>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={busy || !name.trim()}>{busy ? 'Creating...' : 'Create sprint'}</button></footer>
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
      <Modal title={`Start ${sprint.name}?`} subtitle={projectTitle} onClose={onClose} labelledBy="tasks-start-sprint-title">
        <div className="modal-body">
          <div className="sprint-confirmation-summary"><strong>{dateLabel(sprint.startsAt)} – {dateLabel(sprint.endsAt)}</strong><p>Sprint goal</p><span>{sprint.goal || 'No sprint goal has been set.'}</span><div className="sprint-confirmation-counts"><span>{selected.length} selected</span><span>{assignedCount} assigned</span><span>{selected.length - assignedCount} unassigned</span></div></div>
          <p className="muted">Starting this sprint makes the selected work active. Unselected tasks remain in the project backlog.</p>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="button" className="button button-primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Starting...' : 'Start sprint'}</button></footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

function CompleteSprintModal({ sprint, tasks, plannedSprint, onClose, onConfirm }: {
  sprint: Sprint
  tasks: TaskItem[]
  plannedSprint: Sprint | null
  onClose: () => void
  onConfirm: (destinationId: string | null) => Promise<void>
}) {
  const [destination, setDestination] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const unfinished = tasks.filter((task) => task.sprintId === sprint.id && task.status !== TASK_STATUS_LABELS.complete)

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await onConfirm(destination || null)
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to complete the sprint.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Complete sprint dialog">
      {/* Unfinished tasks remain visible and can be moved to backlog or a planned sprint during completion. */}
      <Modal title={`Complete ${sprint.name}?`} subtitle={`${tasks.filter((task) => task.sprintId === sprint.id && task.status === TASK_STATUS_LABELS.complete).length} of ${tasks.filter((task) => task.sprintId === sprint.id).length} tasks complete`} onClose={onClose} labelledBy="tasks-complete-sprint-title">
        <div className="modal-body">
          <strong>{unfinished.length} unfinished tasks</strong>
          <div className="unfinished-task-list">{unfinished.map((task) => <div key={task.id}><strong>{task.key}</strong><span>{task.title}</span><span className={`task-status-pill ${statusClass(task.status)}`}>{task.status}</span></div>)}</div>
          <fieldset className="sprint-destination-group"><legend>Move unfinished tasks to</legend>
            <label className={`sprint-destination${!destination ? ' selected' : ''}`}><input type="radio" name="sprint-destination" checked={!destination} onChange={() => setDestination('')} /><span><strong>Project backlog</strong><small>Plan them again later.</small></span></label>
            {plannedSprint && <label className={`sprint-destination${destination === plannedSprint.id ? ' selected' : ''}`}><input type="radio" name="sprint-destination" checked={destination === plannedSprint.id} onChange={() => setDestination(plannedSprint.id)} /><span><strong>{plannedSprint.name}</strong><small>Move them to the next planned sprint.</small></span></label>}
          </fieldset>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="button" className="button button-primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Completing...' : 'Complete sprint'}</button></footer>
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
      <Modal title="Move task" subtitle={`${task.key} · ${task.title}`} onClose={onClose} labelledBy="tasks-move-title" className="move-task-modal">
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
            <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
            <button type="button" className="button button-primary" disabled={busy || !destinations.length} onClick={() => void submit()}>{busy ? 'Moving...' : 'Move task'}</button>
          </footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

function TaskTable({ tasks, assignees, selectedId, hasActiveSprint, onOpen, onEdit, onCycleStatus, onMove }: {
  selectedId?: string
  onEdit: (task: TaskItem) => void
  tasks: TaskItem[]
  assignees: AssigneeOption[]
  hasActiveSprint: boolean
  onOpen: (task: TaskItem) => void
  onCycleStatus: (task: TaskItem) => void
  onMove: (task: TaskItem, sprintId: string | null) => void
}) {
  const assigneeById = new Map(assignees.map((assignee) => [assignee.id, assignee]))
  return (
    <SectionErrorBoundary section="Tasks table">
      <div className="table-scroll" role="region" aria-label="Tasks" tabIndex={0}>
        <table className="data-table task-data-table">
          <thead><tr><th>Key</th><th>Task</th>{!selectedId && <th>Assignee</th>}<th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {tasks.map((task) => {
              const assignee = task.assigneeId ? assigneeById.get(task.assigneeId) : undefined
              return (
                <tr key={task.id} aria-current={task.id === selectedId ? "true" : undefined}>
                  <td data-label="Key"><button type="button" className="task-key-button" onClick={() => onOpen(task)}>{task.key}</button></td>
                  <td data-label="Task"><button type="button" className="task-title-button" onClick={() => onOpen(task)}><strong>{task.title}</strong>{!selectedId && <small>{task.description}</small>}</button></td>
                  {!selectedId && <td data-label="Assignee">{assignee ? <span className="task-assignee"><span className="avatar avatar-small">{initials(assignee.name)}</span><span>{assignee.name}</span></span> : <span className="task-unassigned"><UserRound size={14} />Unassigned</span>}</td>}
                  <td data-label="Status"><button type="button" className={`task-status-pill ${statusClass(task.status)}`} aria-label={`Change status for ${task.key}; current status ${statusLabel(task.status)}`} onClick={() => onCycleStatus(task)}>{statusLabel(task.status)}<CircleDot size={13} /></button></td>
                  <td data-label="Actions"><SectionErrorBoundary section={`Actions for ${task.key}`}><ActionMenu label={`Actions for ${task.key}`} actions={[
                    { label: 'Edit task', onSelect: () => onEdit(task) },
                    task.sprintId
                      ? { label: 'Move to backlog', onSelect: () => onMove(task, null) }
                      : hasActiveSprint ? { label: 'Add to active sprint', onSelect: () => onMove(task, '__active_sprint__') } : null,
                  ].filter((action): action is NonNullable<typeof action> => action !== null)} /></SectionErrorBoundary></td>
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

export default function Tasks({ project, teamName }: { project: ProjectMetadata; teamName?: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [sprints, setSprints] = useState<Sprint[]>([])
  const [assignees, setAssignees] = useState<AssigneeOption[]>([])
  const [stories, setStories] = useState<Array<{ id: string; key: string; title: string }>>([])
  const [requestedScope, setScope] = useState<TaskScope>('sprint')
  const lastTrigger = useRef<HTMLElement | null>(null)
  const [query, setQuery] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('all')
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null)
  const [reassigningTask, setReassigningTask] = useState<TaskItem | null>(null)
  const [movingTask, setMovingTask] = useState<TaskItem | null>(null)
  const [creatingSprint, setCreatingSprint] = useState(false)
  const [startingSprint, setStartingSprint] = useState(false)
  const [completingSprint, setCompletingSprint] = useState(false)
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const selectedTask = tasks.find((task) => task.id === searchParams.get('task')) ?? null

  const reload = useCallback(async () => {
    setLoading(true)
    const result = await getTaskBoard(project.id)
    setLoading(false)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to load tasks.')
      return
    }
    setError('')
    setTasks(result.data.tasks)
    setSprints(result.data.sprints)
    window.dispatchEvent(new CustomEvent('agile-task-board-updated'))
    setAssignees(result.data.assignees)
    const planned = result.data.sprints.find((sprint) => sprint.status === SPRINT_STATUS_LABELS.planned)
    if (planned) {
      const plannedTasks = result.data.tasks.filter((task) => task.sprintId === planned.id)
      setSelectedTaskIds((plannedTasks.length ? plannedTasks : result.data.tasks.filter((task) => task.sprintId === null && task.status !== TASK_STATUS_LABELS.complete)).map((task) => task.id))
    }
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
      const planned = result.data.sprints.find((sprint) => sprint.status === SPRINT_STATUS_LABELS.planned)
      if (planned) {
        const plannedTasks = result.data.tasks.filter((task) => task.sprintId === planned.id)
        setSelectedTaskIds((plannedTasks.length ? plannedTasks : result.data.tasks.filter((task) => task.sprintId === null && task.status !== TASK_STATUS_LABELS.complete)).map((task) => task.id))
      }
    })
    return () => { active = false }
  }, [project.id])

  const activeSprint = sprints.find((sprint) => sprint.status === SPRINT_STATUS_LABELS.active) ?? null
  const plannedSprint = sprints.filter((sprint) => sprint.status === SPRINT_STATUS_LABELS.planned).sort((left, right) => right.number - left.number)[0] ?? null
  // Links from the dashboard can point to a task outside the current sprint.
  let scope = requestedScope
  if (selectedTask && requestedScope !== 'planned') {
    if (selectedTask.sprintId === null) scope = 'backlog'
    else if (selectedTask.sprintId === plannedSprint?.id) scope = 'planned'
    else scope = 'sprint'
  }
  const showPlanning = !!plannedSprint && (scope === 'planned' || !activeSprint)
  const displayedSprint = showPlanning ? plannedSprint : activeSprint
  const sprintTasks = tasks.filter((task) => task.sprintId === activeSprint?.id)
  const backlogTasks = tasks.filter((task) => task.sprintId === null)
  const visibleScope = scope === 'sprint' && activeSprint ? sprintTasks : backlogTasks
  const todoCount = sprintTasks.filter((task) => task.status === TASK_STATUS_LABELS.todo).length
  const inProgressCount = sprintTasks.filter((task) => task.status === TASK_STATUS_LABELS.inProgress).length
  const completionCount = sprintTasks.filter((task) => task.status === TASK_STATUS_LABELS.complete).length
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
  const planningTasks = tasks.filter((task) => task.status !== TASK_STATUS_LABELS.complete && (task.sprintId === null || task.sprintId === plannedSprint?.id))
  const filteredPlanningTasks = planningTasks.filter((task) => `${task.key} ${task.title} ${task.description}`.toLowerCase().includes(query.trim().toLowerCase()))

  function openTask(task: TaskItem) {
    lastTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSearchParams({ tab: 'tasks', task: task.id }, { replace: !!selectedTask })
  }

  function closeTaskDetails() {
    setScope(scope)
    setSearchParams({ tab: 'tasks' }, { replace: true })
    requestAnimationFrame(() => lastTrigger.current?.focus())
  }

  function switchScope(next: TaskScope) {
    if (selectedTask) setSearchParams({ tab: 'tasks' }, { replace: true })
    setScope(next)
  }

  async function update(task: TaskItem) {
    const result = await updateTask(task)
    if (result.error || !result.data) throw new Error(result.error ?? 'Unable to update the task.')
    setTasks((current) => current.map((item) => item.id === task.id ? result.data! : item))
    setEditingTask(null)
    window.dispatchEvent(new CustomEvent('agile-task-board-updated'))
  }

  async function cycleStatus(task: TaskItem) {
    const result = await cycleTaskStatus(task.id)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to update task status.')
      return
    }
    setTasks((current) => current.map((item) => item.id === task.id ? result.data! : item))
    window.dispatchEvent(new CustomEvent('agile-task-board-updated'))
  }

  async function moveTask(task: TaskItem, targetSprintId: string | null) {
    const sprintId = targetSprintId === '__active_sprint__' ? activeSprint?.id ?? null : targetSprintId
    if (!sprintId && targetSprintId === '__active_sprint__') {
      setError('Create an active sprint before moving backlog tasks into it.')
      return
    }
    try {
      await update({ ...task, sprintId })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to move the task.')
    }
  }

  async function saveSprint(input: { name: string; goal: string; startsAt: string; endsAt: string }) {
    const result = await createSprint(project.id, input)
    if (result.error || !result.data) throw new Error(result.error ?? 'Unable to create the sprint.')
    const initialSelection = tasks.filter((task) => task.sprintId === null && task.status !== TASK_STATUS_LABELS.complete).map((task) => task.id)
    setSelectedTaskIds(initialSelection)
    await reload()
    setScope('planned')
  }

  async function beginSprint() {
    if (!plannedSprint) return
    const result = await startSprint(plannedSprint.id, selectedTaskIds)
    if (result.error || !result.data) throw new Error(result.error ?? 'Unable to start the sprint.')
    switchScope('sprint')
    await reload()
  }

  async function finishSprint(destinationId: string | null) {
    if (!activeSprint) return
    const result = await completeSprintAndMoveTasks(activeSprint.id, destinationId)
    if (result.error || !result.data) throw new Error(result.error ?? 'Unable to complete the sprint.')
    setScope(plannedSprint ? 'planned' : 'backlog')
    await reload()
  }

  function togglePlannedTask(taskId: string) {
    setSelectedTaskIds((current) => current.includes(taskId)
      ? current.filter((id) => id !== taskId)
      : [...current, taskId])
  }

  const selectedSprintLabel = activeSprint && `${activeSprint.name} (${sprintTasks.length})`
  const taskSprint = selectedTask ? sprints.find((sprint) => sprint.id === selectedTask.sprintId) ?? null : null
  const taskStory = selectedTask?.storyId ? stories.find((story) => story.id === selectedTask.storyId) : undefined
  const moveDestinations = [
    ...(movingTask?.sprintId ? [{ id: null, label: 'Project backlog', hint: 'Return this task to the unscheduled work list.' }] : []),
    ...sprints.filter((sprint) => sprint.status !== SPRINT_STATUS_LABELS.completed && sprint.id !== movingTask?.sprintId)
      .map((sprint) => ({ id: sprint.id, label: sprint.name, hint: sprint.status === SPRINT_STATUS_LABELS.planned ? 'Next planned sprint' : 'Current sprint' })),
  ]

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
        ) : (
          <section className="panel-card sprint-summary-card">
            <div className="sprint-summary-top">
              <div className="sprint-title-lockup">
                <span className="sprint-icon"><CalendarDays size={19} /></span>
                <div><p className="eyebrow">{displayedSprint?.status === SPRINT_STATUS_LABELS.active ? 'CURRENT SPRINT' : displayedSprint ? 'PLANNED SPRINT' : 'SPRINT PLANNING'}</p><h2>{displayedSprint?.name ?? 'No sprint planned'}</h2></div>
              </div>
              <div className="sprint-summary-actions">
                {displayedSprint && <span className={`sprint-state-badge${displayedSprint.status === SPRINT_STATUS_LABELS.active ? ' active' : ''}`}>{displayedSprint.status}</span>}
                {displayedSprint?.status === SPRINT_STATUS_LABELS.planned && activeSprint && <button type="button" className="button button-secondary" onClick={() => switchScope('sprint')}>View current sprint</button>}
                {displayedSprint?.status === SPRINT_STATUS_LABELS.planned && !activeSprint && <button type="button" className="button button-primary" onClick={() => setStartingSprint(true)}>Start sprint</button>}
                {activeSprint && displayedSprint?.id === activeSprint.id && <button type="button" className="button button-primary" onClick={() => setCompletingSprint(true)}><Check size={14} />Complete sprint</button>}
                {activeSprint && displayedSprint?.id === activeSprint.id && !plannedSprint && <button type="button" className="button button-secondary" onClick={() => setCreatingSprint(true)}>Plan next sprint</button>}
                {activeSprint && displayedSprint?.id === activeSprint.id && plannedSprint && <button type="button" className="button button-secondary" onClick={() => switchScope('planned')}>Plan {plannedSprint.name}</button>}
                {!activeSprint && !plannedSprint && <button type="button" className="button button-primary" onClick={() => setCreatingSprint(true)}>Create sprint</button>}
              </div>
            </div>
            {displayedSprint ? (
              <>
                <div className="sprint-summary-meta">
                  <span><CalendarDays size={14} />{dateLabel(displayedSprint.startsAt)} – {dateLabel(displayedSprint.endsAt)}{teamName && <strong>{teamName}</strong>}</span>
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
                {displayedSprint.status === SPRINT_STATUS_LABELS.planned && activeSprint && <p className="muted sprint-empty-copy">Complete {activeSprint.name} before starting this sprint.</p>}
              </>
            ) : <p className="muted sprint-empty-copy">Create a sprint to select backlog tasks and plan the next work period.</p>}
          </section>
        )}

        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className={selectedTask ? 'task-workspace has-selection' : 'task-workspace'}>
          <section className="panel-card task-list-card">
            {/* Planned sprint checkboxes select task IDs; the API applies those assignments only after confirmation. */}
            {showPlanning && plannedSprint ? <>
              <div className="planned-backlog-summary"><div><strong>Plan sprint backlog</strong><p>Checked tasks go into {plannedSprint.name}. The rest stay in the backlog.</p></div><strong>{selectedTaskIds.length} selected</strong></div>
              <div className="table-toolbar task-toolbar"><SearchInput id="tasks-planning-search" value={query} onChange={setQuery} placeholder={workspaceLabels.tasksSearch} /></div>
              {loading ? <p className="empty-state" role="status">Loading tasks...</p> : <div className="table-scroll" role="region" aria-label="Sprint planning backlog" tabIndex={0}>
                <table className="data-table task-data-table planning-task-table">
                  <thead><tr><th><span className="sr-only">Select</span></th><th>Key</th><th>Task</th><th>Assignee</th></tr></thead>
                  <tbody>{filteredPlanningTasks.map((task) => {
                    const assignee = assignees.find((item) => item.id === task.assigneeId)
                    return <tr key={task.id} aria-current={task.id === selectedTask?.id ? "true" : undefined}><td data-label="Select"><input type="checkbox" aria-label={`Add ${task.key} to ${plannedSprint.name}`} checked={selectedTaskIds.includes(task.id)} onChange={() => togglePlannedTask(task.id)} /></td><td data-label="Key"><button type="button" className="task-key-button" onClick={() => openTask(task)}>{task.key}</button></td><td data-label="Task"><button type="button" className="task-title-button" onClick={() => openTask(task)}><strong>{task.title}</strong>{!selectedTask && <small>{task.description}</small>}</button></td><td data-label="Assignee">{assignee?.name ?? <span className="task-unassigned"><UserRound size={14} />Unassigned</span>}</td></tr>
                  })}</tbody>
                </table>
                {!filteredPlanningTasks.length && <p className="empty-state roomy">No backlog tasks are available to plan.</p>}
              </div>}
            </> : <>
              <div className="task-scope-switch" role="group" aria-label="Task scope">
                {activeSprint && <button type="button" aria-pressed={scope === 'sprint'} className={scope === 'sprint' ? 'active' : ''} onClick={() => switchScope('sprint')}>{selectedSprintLabel}</button>}
                <button type="button" aria-pressed={!activeSprint || scope === 'backlog'} className={!activeSprint || scope === 'backlog' ? 'active' : ''} onClick={() => switchScope('backlog')}>Backlog ({backlogTasks.length})</button>
                {activeSprint && plannedSprint && <button type="button" aria-pressed={scope === 'planned'} className={scope === 'planned' ? 'active' : ''} onClick={() => switchScope('planned')}>{plannedSprint.name} backlog</button>}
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
                <TaskTable selectedId={selectedTask?.id} onEdit={setEditingTask} tasks={filteredTasks} assignees={assignees} hasActiveSprint={!!activeSprint} onOpen={openTask} onCycleStatus={(task) => void cycleStatus(task)} onMove={(task, sprintId) => void moveTask(task, sprintId)} />
              )}
            </>}
          </section>
          {selectedTask && (
            <TaskDetailsPanel
              task={selectedTask}
              assignees={assignees}
              sprint={taskSprint}
              story={taskStory}
              onClose={closeTaskDetails}
              onEdit={() => setEditingTask(selectedTask)}
              onReassign={() => setReassigningTask(selectedTask)}
              onMove={() => setMovingTask(selectedTask)}
            />
          )}
        </div>
        {editingTask && <TaskEditorModal task={editingTask} projectTitle={project.title} onClose={() => setEditingTask(null)} onSave={update} />}
        {reassigningTask && <ReassignTaskModal task={reassigningTask} assignees={assignees} onClose={() => setReassigningTask(null)} onSave={(assigneeId) => update({ ...reassigningTask, assigneeId })} />}
        {movingTask && <MoveTaskModal task={movingTask} current={sprints.find((sprint) => sprint.id === movingTask.sprintId)?.name ?? 'Project backlog'} destinations={moveDestinations} onClose={() => setMovingTask(null)} onConfirm={(destinationId) => update({ ...movingTask, sprintId: destinationId })} />}
        {creatingSprint && <CreateSprintModal project={project} onClose={() => setCreatingSprint(false)} onSave={saveSprint} />}
        {startingSprint && plannedSprint && <StartSprintModal sprint={plannedSprint} projectTitle={project.title} tasks={tasks.filter((task) => selectedTaskIds.includes(task.id))} assignees={assignees} onClose={() => setStartingSprint(false)} onConfirm={beginSprint} />}
        {completingSprint && activeSprint && <CompleteSprintModal sprint={activeSprint} tasks={tasks} plannedSprint={plannedSprint} onClose={() => setCompletingSprint(false)} onConfirm={finishSprint} />}
      </div>
    </SectionErrorBoundary>
  )
}
