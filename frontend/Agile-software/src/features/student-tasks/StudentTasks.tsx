import { useEffect, useState } from 'react'
import { CalendarDays, Check, ChevronDown, UserRound, X } from 'lucide-react'
import { getTaskBoard, TASK_STATUS_LABELS, updateTask, type TaskBoard } from '../../api/tasksApi'
import type { TaskItem, TaskStatus, WorkspaceUser } from '../../types'
import './StudentTasks.css'

const tone = (status: string) => `st-badge st-${status.toLowerCase().replace(/ /g, '-')}`
const label = (status: TaskStatus) => status === TASK_STATUS_LABELS.complete ? 'Done' : status

export default function StudentTasks({ projectId, user, previewId, query }: { projectId: string; user: WorkspaceUser; previewId: string | null; query: string }) {
  const [board, setBoard] = useState<TaskBoard | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    let active = true
    void getTaskBoard(projectId).then((result) => {
      if (!active) return
      setBoard(result.data)
      setError(result.error ?? '')
      // show the first of my tasks, as in the design
      const me = previewId ?? result.data?.assignees.find((person) => person.email === user.email)?.id ?? user.id
      setOpenId(result.data?.tasks.find((task) => task.assigneeId === me)?.id ?? null)
    })
    return () => { active = false }
  }, [projectId, previewId, user.email, user.id])

  if (!board) return <p className={error ? 'inline-error' : 'empty-state'}>{error || 'Loading tasks...'}</p>

  const myId = previewId ?? board.assignees.find((person) => person.email === user.email)?.id ?? user.id
  const found = board.tasks.filter((task) => `${task.key} ${task.title}`.toLowerCase().includes(query.toLowerCase()))
  const groups = [
    { title: 'My tasks', items: found.filter((task) => task.assigneeId === myId) },
    { title: 'Available tasks', items: found.filter((task) => !task.assigneeId) },
  ]
  const open = board.tasks.find((task) => task.id === openId)
  const sprint = board.sprints.find((item) => item.id === open?.sprintId)

  async function changeStatus(task: TaskItem, status: TaskStatus) {
    const result = await updateTask({ ...task, status })
    if (!result.data) return setError(result.error ?? 'Unable to update the task.')
    setError('')
    setBoard((current) => current && { ...current, tasks: current.tasks.map((item) => item.id === task.id ? { ...task, status } : item) })
    window.dispatchEvent(new Event('agile-task-board-updated'))
  }

  return (
    <div className={open ? 'st st-open' : 'st'}>
      <div>
        {groups.map((group) => (
          <section key={group.title}>
            <h2>{group.title} · {group.items.length}</h2>
            <div className="st-list">
              {group.items.map((task) => (
                <button type="button" key={task.id} className={task.id === openId ? 'st-row selected' : 'st-row'} onClick={() => { setOpenId(task.id); setMenu(false) }}>
                  <b>{task.key}</b><span>{task.title}</span><span className={tone(task.status)}>{label(task.status)}</span>
                </button>
              ))}
              {!group.items.length && <p className="st-empty">No tasks here yet.</p>}
            </div>
          </section>
        ))}
      </div>

      {open && (
        <aside className="st-panel">
          <button type="button" className="st-close" aria-label="Close" onClick={() => setOpenId(null)}><X /></button>
          <span className="st-key">{open.key}</span>
          <h3>{open.title}</h3>
          <p>{open.description}</p>
          <div className="st-meta">
            <span><UserRound /><span><small>Assignee</small><b>{board.assignees.find((person) => person.id === open.assigneeId)?.name ?? 'Unassigned'}</b></span></span>
            <span><CalendarDays /><span><small>Sprint</small><b>{sprint ? String(sprint.number).padStart(2, '0') : 'Backlog'}</b></span></span>
          </div>
          <div className="st-status">
            <span>Status</span>
            <div className="st-drop">
              <button type="button" aria-expanded={menu} disabled={open.assigneeId !== myId} onClick={() => setMenu(!menu)}>{label(open.status)}<ChevronDown /></button>
              {menu && (
                <ul>
                  {Object.values(TASK_STATUS_LABELS).map((status) => (
                    <li key={status}>
                      <button type="button" aria-selected={status === open.status} disabled={status === TASK_STATUS_LABELS.changesRequested}
                        onClick={() => { setMenu(false); void changeStatus(open, status) }}>
                        {label(status)}{status === open.status && <Check />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          {error && <p className="inline-error" role="alert">{error}</p>}
        </aside>
      )}
    </div>
  )
}
