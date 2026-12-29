import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, ChevronDown, Tag, Users, X } from 'lucide-react'
import { getTaskBoard, isAvailableTask, saveStudentTask, TASK_STATUS_LABELS, type StudentTaskAction, type TaskBoard } from '../../api/tasksApi'
import { getProjects } from '../../api/workspaceApi'
import type { TaskItem, TaskStatus, WorkspaceUser } from '../../types'
import './StudentTasks.css'

const tone = (status: string) => `st-badge st-${status.toLowerCase().replace(/ /g, '-')}`
const label = (status: TaskStatus) => status === TASK_STATUS_LABELS.complete ? 'Done' : status
function due(date?: string) {
  if (!date) return 'No date'
  const day = new Date(date.slice(0, 10) + 'T00:00:00')
  return Number.isNaN(day.getTime()) ? 'No date' : day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function StudentTasks({ projectId, user, query }: { projectId: string; user: WorkspaceUser; query: string }) {
  const [params, setParams] = useSearchParams()
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([])
  const [selected, setSelected] = useState(projectId)
  const [board, setBoard] = useState<TaskBoard | null>(null)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [pending, setPending] = useState('')
  const saving = useRef(false)
  const panel = useRef<HTMLElement>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const openId = params.get('task')
  const myId = user.id

  useEffect(() => {
    let active = true
    let version = 0
    async function load() {
      const current = ++version
      try {
        const [list, result] = await Promise.all([getProjects(), getTaskBoard(selected)])
        if (!active || current !== version) return
        if (!list.data || !result.data) throw new Error(list.error || result.error || 'Unable to load tasks.')
        setProjects(list.data)
        setBoard(result.data)
        setLoadError('')
      } catch (reason) {
        if (active && current === version) setLoadError(reason instanceof Error ? reason.message : 'Unable to load tasks.')
      }
    }
    // Another tab may have claimed a task while this list was open.
    function refresh() { void load() }
    refresh()
    window.addEventListener('storage', refresh)
    return () => { active = false; window.removeEventListener('storage', refresh) }
  }, [selected, retry])

  const available = board?.tasks.filter((task) => task.assigneeId === myId || isAvailableTask(task)) ?? []
  const needle = query.trim().toLowerCase()
  const found = available.filter((task) => (task.key + ' ' + task.title).toLowerCase().includes(needle))
  const groups = [
    { title: 'My tasks', items: found.filter((task) => task.assigneeId === myId) },
    { title: 'Available tasks', items: found.filter(isAvailableTask) },
  ]
  const open = found.find((task) => task.id === openId)
  const sprint = board?.sprints.find((item) => item.id === open?.sprintId)
  const menu = !!open && menuId === open.id

  useEffect(() => {
    if (open && window.innerWidth <= 1000) panel.current?.scrollIntoView({ block: 'start' })
  }, [open])

  function show(id: string | null) {
    const next = new URLSearchParams(params)
    next.set('tab', 'tasks')
    if (id) next.set('task', id)
    else next.delete('task')
    setParams(next, { replace: Boolean(openId) })
    setMenuId(null)
    setError('')
  }

  async function save(task: TaskItem, action: StudentTaskAction) {
    if (saving.current) return
    saving.current = true
    setPending(action.kind === 'claim' ? 'Claiming task…' : 'Saving status…')
    setMenuId(null)
    setError('')
    try {
      const result = await saveStudentTask(selected, task.id, myId, action)
      if (!result.data) throw new Error(result.error || 'Unable to update this task.')
      const saved = result.data
      setBoard((current) => current && { ...current, tasks: current.tasks.map((item) => item.id === saved.id ? saved : item) })
      window.dispatchEvent(new Event('agile-task-board-updated'))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update this task.')
      setRetry((value) => value + 1)
    } finally {
      saving.current = false
      setPending('')
    }
  }

  if (loadError) return (
    <div className="inline-error" role="alert">{loadError}{' '}
      <button type="button" className="button button-secondary" onClick={() => {
        setLoadError('')
        setBoard(null)
        setRetry((value) => value + 1)
      }}>Retry</button>
    </div>
  )
  if (!board) return <p className="empty-state" role="status">Loading tasks…</p>

  return (
    <div className={open ? 'st st-open' : 'st'}>
      <div className="st-main">
        <div className="st-head">
          <h2>Tasks</h2>
          <select aria-label="Project" value={selected} disabled={!!pending} onChange={(event) => {
            show(null)
            setBoard(null)
            setSelected(event.target.value)
          }}>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
          </select>
        </div>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {openId && !available.some((task) => task.id === openId) && (
          <p role="status">This task is unavailable. <button type="button" onClick={() => show(null)}>Dismiss</button></p>
        )}
        <div className="st-table" aria-busy={!!pending}>
          <div className="st-columns"><span>Key</span><span>Title</span><span>Status</span><span>Due date</span></div>
          {groups.map((group) => (
            <section key={group.title}>
              <h3>{group.title} · {group.items.length}</h3>
              {group.items.map((task) => (
                <button type="button" key={task.id} disabled={!!pending} className={task.id === openId ? 'st-row selected' : 'st-row'} onClick={() => show(task.id)}>
                  <b>{task.key}</b><span>{task.title}</span><span className={tone(task.status)}>{label(task.status)}</span><span className="st-due">{due(task.dueDate)}</span>
                </button>
              ))}
              {!group.items.length && <p className="st-empty">{needle ? 'No matching tasks.' : 'No tasks here yet.'}</p>}
            </section>
          ))}
        </div>
      </div>

      {open && (
        <aside ref={panel} className="st-panel" aria-label="Task details">
          <button type="button" className="st-close" aria-label="Close" disabled={!!pending} onClick={() => show(null)}><X /></button>
          <span className="st-key">{open.key}</span>
          <h4>{open.title}</h4>
          <span className={tone(open.status)}>{label(open.status)}</span>
          <div className="st-block"><strong>Description</strong><p>{open.description}</p></div>
          <div className="st-field"><Users /><strong>Assignee</strong><span className="st-chip">{board.assignees.find((person) => person.id === open.assigneeId)?.name ?? (open.assigneeId === myId ? user.name : 'Unassigned')}</span></div>
          <div className="st-field"><Tag /><strong>Sprint</strong><span className="st-chip">{sprint ? `Sprint ${String(sprint.number).padStart(2, '0')}` : 'Backlog'}</span></div>

          {pending && <span role="status">{pending}</span>}
          {isAvailableTask(open) && <button type="button" className="st-claim" disabled={!!pending} onClick={() => void save(open, { kind: 'claim' })}>Claim task</button>}

          {open.assigneeId === myId && (
            <div className="st-drop">
              <button type="button" disabled={!!pending} aria-expanded={menu} onClick={() => setMenuId(menu ? null : open.id)}>{label(open.status)}<ChevronDown /></button>
              {menu && (
                <ul>
                  {Object.values(TASK_STATUS_LABELS).map((status) => (
                    <li key={status}>
                      <button type="button" aria-pressed={status === open.status} disabled={!!pending || status === open.status || status === TASK_STATUS_LABELS.changesRequested}
                        onClick={() => void save(open, { kind: 'status', status, previous: open.status })}>
                        {label(status)}{status === open.status && <Check />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      )}
    </div>
  )
}
