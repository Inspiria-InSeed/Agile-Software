// Task board loads API state, derives filters/counts, and coordinates sprint/task mutations.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, CircleDot, UserRound } from 'lucide-react'
import { cycleTaskStatus, getTaskBoard, SPRINT_STATUS_LABELS, TASK_STATUS_LABELS, updateTask } from '../../api/tasksApi'
import ActionMenu from '../../components/common/ActionMenu'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import { workspaceLabels } from '../../config/workspaceLabels'
import SprintActionsMenu from './SprintActionsMenu'
import type { AssigneeOption, ProjectMetadata, Sprint, TaskItem } from '../../types'

type TaskScope = 'sprint' | 'backlog'

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00`))
}

function statusClass(status: string) {
  return `task-status-${status.toLowerCase().replace(/\s+/g, '-')}`
}

function TaskEditorModal({ task, assignees, onClose, onSave }: {
  task: TaskItem
  assignees: AssigneeOption[]
  onClose: () => void
  onSave: (task: TaskItem) => Promise<void>
}) {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [assigneeId, setAssigneeId] = useState(task.assigneeId ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await onSave({ ...task, title: title.trim(), description: description.trim(), assigneeId: assigneeId || null })
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update the task.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Task details dialog">
      <Modal title={task.key} subtitle={task.title} onClose={onClose} labelledBy="tasks-edit-title">
        <form className="modal-body" onSubmit={(event) => void submit(event)}>
          <label className="field-label" htmlFor="tasks-edit-task-title">Task title <span className="required-mark">*</span></label>
          <input id="tasks-edit-task-title" className="text-input" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} autoFocus />
          <label className="field-label" htmlFor="tasks-edit-task-description">Description</label>
          <textarea id="tasks-edit-task-description" className="text-input task-description-input" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} />
          <label className="field-label" htmlFor="tasks-edit-task-assignee">Assignee</label>
          <select id="tasks-edit-task-assignee" className="text-input" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
            <option value="">Unassigned</option>
            {assignees.map((assignee) => <option key={assignee.id} value={assignee.id}>{assignee.name}</option>)}
          </select>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer">
            <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={!title.trim() || busy}>{busy ? 'Saving...' : 'Save task'}</button>
          </footer>
        </form>
      </Modal>
    </SectionErrorBoundary>
  )
}

function TaskTable({ tasks, assignees, hasActiveSprint, onOpen, onCycleStatus, onMove }: {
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
      <div className="table-scroll">
        <table className="data-table task-data-table">
          <thead><tr><th>Key</th><th>Task</th><th>Assignee</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {tasks.map((task) => {
              const assignee = task.assigneeId ? assigneeById.get(task.assigneeId) : undefined
              return (
                <tr key={task.id}>
                  <td><button type="button" className="task-key-button" onClick={() => onOpen(task)}>{task.key}</button></td>
                  <td><button type="button" className="task-title-button" onClick={() => onOpen(task)}><strong>{task.title}</strong><small>{task.description}</small></button></td>
                  <td>{assignee ? <span className="task-assignee"><span className="avatar avatar-small">{initials(assignee.name)}</span><span>{assignee.name}</span></span> : <span className="task-unassigned"><UserRound size={14} />Unassigned</span>}</td>
                  <td><button type="button" className={`task-status-pill ${statusClass(task.status)}`} aria-label={`Change status for ${task.key}; current status ${task.status}`} onClick={() => onCycleStatus(task)}>{task.status}<CircleDot size={13} /></button></td>
                  <td><SectionErrorBoundary section={`Actions for ${task.key}`}><ActionMenu label={`Actions for ${task.key}`} actions={[
                    { label: 'Edit task', onSelect: () => onOpen(task) },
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

export default function Tasks({ project }: { project: ProjectMetadata }) {
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [sprints, setSprints] = useState<Sprint[]>([])
  const [assignees, setAssignees] = useState<AssigneeOption[]>([])
  const [scope, setScope] = useState<TaskScope>('sprint')
  const [query, setQuery] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('all')
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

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
    setAssignees(result.data.assignees)
  }, [project.id])

  useEffect(() => {
    let active = true
    void getTaskBoard(project.id).then((result) => {
      if (!active) return
      setLoading(false)
      if (result.error || !result.data) {
        setError(result.error ?? 'Unable to load tasks.')
        return
      }
      setTasks(result.data.tasks)
      setSprints(result.data.sprints)
      setAssignees(result.data.assignees)
    })
    return () => { active = false }
  }, [project.id])

  const activeSprint = sprints.find((sprint) => sprint.status === SPRINT_STATUS_LABELS.active) ?? null
  const sprintTasks = tasks.filter((task) => task.sprintId === activeSprint?.id)
  const backlogTasks = tasks.filter((task) => task.sprintId === null)
  const visibleScope = scope === 'sprint' && activeSprint ? sprintTasks : backlogTasks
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

  async function update(task: TaskItem) {
    const result = await updateTask(task)
    if (result.error || !result.data) throw new Error(result.error ?? 'Unable to update the task.')
    setTasks((current) => current.map((item) => item.id === task.id ? result.data! : item))
    window.dispatchEvent(new CustomEvent('agile-task-board-updated'))
  }

  async function cycleStatus(task: TaskItem) {
    const result = await cycleTaskStatus(task.id)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to update task status.')
      return
    }
    setTasks((current) => current.map((item) => item.id === task.id ? result.data! : item))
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

  const selectedSprintLabel = activeSprint ? `${activeSprint.name} (${sprintTasks.length})` : 'Active sprint (0)'
  const sprintActionsProjectId = project.id

  return (
    <SectionErrorBoundary section="Tasks feature">
      <div className="task-management-page">
        <section className="panel-card sprint-summary-card">
          <div className="sprint-summary-top">
            <div className="sprint-title-lockup">
              <span className="sprint-icon"><CalendarDays size={19} /></span>
              <div><p className="eyebrow">CURRENT SPRINT</p><h2>{activeSprint?.name ?? 'No active sprint'}</h2></div>
            </div>
            <div className="sprint-summary-actions">
              {activeSprint && <span className="status-pill status-progress"><span className="status-indicator" />{activeSprint.status}</span>}
              <SprintActionsMenu projectId={sprintActionsProjectId} activeSprint={activeSprint} onChanged={() => void reload()} />
            </div>
          </div>
          {activeSprint ? (
            <>
              <div className="sprint-summary-meta">
                <span><CalendarDays size={14} />{dateLabel(activeSprint.startsAt)} – {dateLabel(activeSprint.endsAt)}</span>
                <span>{activeSprint.goal || 'No sprint goal has been set.'}</span>
              </div>
              <div className="sprint-progress-copy"><span>{completionCount} of {sprintTasks.length} tasks complete</span><strong>{progress}%</strong></div>
              <div className="progress-track sprint-progress-track" role="progressbar" aria-label="Sprint completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><i style={{ width: `${progress}%` }} /></div>
            </>
          ) : <p className="muted sprint-empty-copy">There is no active sprint. Create the next sprint to plan work.</p>}
        </section>

        {error && <p className="inline-error" role="alert">{error}</p>}
        <section className="panel-card task-list-card">
          <div className="task-scope-switch" role="group" aria-label="Task scope">
            <button type="button" aria-pressed={scope === 'sprint'} className={scope === 'sprint' ? 'active' : ''} onClick={() => setScope('sprint')}>{selectedSprintLabel}</button>
            <button type="button" aria-pressed={scope === 'backlog'} className={scope === 'backlog' ? 'active' : ''} onClick={() => setScope('backlog')}>Backlog ({backlogTasks.length})</button>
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
            <TaskTable tasks={filteredTasks} assignees={assignees} hasActiveSprint={!!activeSprint} onOpen={setSelectedTask} onCycleStatus={(task) => void cycleStatus(task)} onMove={(task, sprintId) => void moveTask(task, sprintId)} />
          )}
        </section>
        {selectedTask && <TaskEditorModal task={selectedTask} assignees={assignees} onClose={() => setSelectedTask(null)} onSave={update} />}
      </div>
    </SectionErrorBoundary>
  )
}
