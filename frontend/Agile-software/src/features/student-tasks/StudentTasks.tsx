import { useEffect, useState } from 'react'
import { Check, ChevronDown, Tag, Users, X } from 'lucide-react'
import { getTaskBoard, TASK_STATUS_LABELS, updateTask, type TaskBoard } from '../../api/tasksApi'
import { getProjects } from '../../api/workspaceApi'
import type { TaskItem, TaskStatus, WorkspaceUser } from '../../types'
import './StudentTasks.css'

const tone = (status: string) => `st-badge st-${status.toLowerCase().replace(/ /g, '-')}`
const label = (status: TaskStatus) => status === TASK_STATUS_LABELS.complete ? 'Done' : status
const due = (date?: string) => date
  ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date}T00:00:00`))
  : 'No date'

export default function StudentTasks({ projectId, user, previewId, query }: { projectId: string; user: WorkspaceUser; previewId: string | null; query: string }) {
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([])
  const [selected, setSelected] = useState(projectId)
  const [board, setBoard] = useState<TaskBoard | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    void getProjects().then((result) => setProjects(result.data ?? []))
  }, [])

  useEffect(() => {
    let active = true
    void getTaskBoard(selected).then((result) => {
      if (!active) return
      setBoard(result.data)
      setError(result.error ?? '')
      const me = previewId ?? result.data?.assignees.find((person) => person.email === user.email)?.id ?? user.id
      // on phones, start with the list instead of the details
      setOpenId(window.innerWidth > 1000 ? result.data?.tasks.find((task) => task.assigneeId === me)?.id ?? null : null)
    })
    return () => { active = false }
  }, [selected, previewId, user.email, user.id])

  if (!board) return <p className={error ? 'inline-error' : 'empty-state'}>{error || 'Loading tasks...'}</p>

  const myId = previewId ?? board.assignees.find((person) => person.email === user.email)?.id ?? user.id
  const found = board.tasks.filter((task) => `${task.key} ${task.title}`.toLowerCase().includes(query.toLowerCase()))
  const groups = [
    { title: 'My tasks', items: found.filter((task) => task.assigneeId === myId) },
    { title: 'Available tasks', items: found.filter((task) => !task.assigneeId) },
  ]
  const open = board.tasks.find((task) => task.id === openId)
  const sprint = board.sprints.find((item) => item.id === open?.sprintId)

  async function save(task: TaskItem) {
    const result = await updateTask(task)
    if (!result.data) return setError(result.error ?? 'Unable to update the task.')
    setError('')
    setBoard((current) => current && { ...current, tasks: current.tasks.map((item) => item.id === task.id ? task : item) })
    window.dispatchEvent(new Event('agile-task-board-updated'))
  }

  function show(id: string) {
    setOpenId(id)
    setMenu(false)
    if (window.innerWidth <= 1000) setTimeout(() => document.querySelector('.st-panel')?.scrollIntoView({ behavior: 'smooth' }))
  }

  return (
    <div className={open ? 'st st-open' : 'st'}>
      <div className="st-main">
        <div className="st-head">
          <h2>Tasks</h2>
          <select aria-label="Project" value={selected} onChange={(event) => setSelected(event.target.value)}>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
          </select>
        </div>
        <div className="st-table">
          <div className="st-columns"><span>Key</span><span>Title</span><span>Status</span><span>Due date</span></div>
          {groups.map((group) => (
            <section key={group.title}>
              <h3>{group.title} · {group.items.length}</h3>
              {group.items.map((task) => (
                <button type="button" key={task.id} className={task.id === openId ? 'st-row selected' : 'st-row'} onClick={() => show(task.id)}>
                  <b>{task.key}</b><span>{task.title}</span><span className={tone(task.status)}>{label(task.status)}</span><span className="st-due">{due(task.dueDate)}</span>
                </button>
              ))}
              {!group.items.length && <p className="st-empty">No tasks here yet.</p>}
            </section>
          ))}
        </div>
      </div>

      {open && (
        <aside className="st-panel">
          <button type="button" className="st-close" aria-label="Close" onClick={() => setOpenId(null)}><X /></button>
          <span className="st-key">{open.key}</span>
          <h4>{open.title}</h4>
          <span className={tone(open.status)}>{label(open.status)}</span>
          <div className="st-block"><strong>Description</strong><p>{open.description}</p></div>
          <div className="st-field"><Users /><strong>Assignee</strong><span className="st-chip">{board.assignees.find((person) => person.id === open.assigneeId)?.name ?? 'Unassigned'}</span></div>
          <div className="st-field"><Tag /><strong>Sprint</strong><span className="st-chip">{sprint ? `Sprint ${String(sprint.number).padStart(2, '0')}` : 'Backlog'}</span></div>

          {!open.assigneeId && <button type="button" className="st-claim" onClick={() => void save({ ...open, assigneeId: myId })}>Claim task</button>}

          {open.assigneeId === myId && (
            <div className="st-drop">
              <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)}>{label(open.status)}<ChevronDown /></button>
              {menu && (
                <ul>
                  {Object.values(TASK_STATUS_LABELS).map((status) => (
                    <li key={status}>
                      <button type="button" aria-selected={status === open.status} disabled={status === TASK_STATUS_LABELS.changesRequested}
                        onClick={() => { setMenu(false); void save({ ...open, status }) }}>
                        {label(status)}{status === open.status && <Check />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {error && <p className="inline-error" role="alert">{error}</p>}
        </aside>
      )}
    </div>
  )
}
