import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, ChevronDown, Circle, Clock, Inbox, Info, Tag, Users, X } from 'lucide-react'
import { getTaskBoard, isAvailableTask, saveStudentTask, TASK_STATUS_LABELS, type StudentTaskAction, type TaskBoard } from '../../api/tasksApi'
import { calendarDate } from '../../utils/sprintDates'
import type { TaskItem, TaskStatus, WorkspaceUser } from '../../types'
import Modal from '../../components/common/Modal'
import { api, initial, label as statusText } from '../../api/workspace'
import { confirmProgress } from '../tasks/confirmProgress'
import { groupTasks } from './claimTaskModel'
import './StudentTasks.css'

const tone = (status: string) => `st-badge st-${status.toLowerCase().replace(/ /g, '-')}`
const label = (status: TaskStatus) => status === TASK_STATUS_LABELS.complete ? 'Done' : status
function badge(status: TaskStatus) {
  const Icon = status === TASK_STATUS_LABELS.todo ? Circle : status === TASK_STATUS_LABELS.complete ? Check : Clock
  return <span className={tone(status)}><Icon aria-hidden="true" />{label(status)}</span>
}
function TaskInfo({ task }: { task: TaskItem }) {
  return <dl className="st-info">
    {task.priority && <div><dt>Priority</dt><dd>{statusText(task.priority)}</dd></div>}
    <div><dt>Due date</dt><dd>{calendarDate(task.dueDate) || 'Not set'}</dd></div>
    {task.storyLabel && <div><dt>User story</dt><dd>{task.storyLabel}</dd></div>}
  </dl>
}

export default function StudentTasks({ projectId, projectTitle, user, query, archived }: {
  archived: boolean; projectId: string; projectTitle: string; user: WorkspaceUser; query: string
}) {
  const [params, setParams] = useSearchParams()
  const selected = projectId
  const [activeSprint, setActiveSprint] = useState('')
  const [board, setBoard] = useState<TaskBoard | null>(null)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [pending, setPending] = useState('')
  const saving = useRef(false)
  const requestVersion = useRef(0)
  const panel = useRef<HTMLElement>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [claimed, setClaimed] = useState<TaskItem | null>(null)
  const [conflict, setConflict] = useState<string | null>(null)
  const [feedback, setFeedback] = useState('')
  const openId = params.get('task')
  const myId = user.id

  useEffect(() => {
    let active = true
    async function load() {
      const current = ++requestVersion.current
      try {
        // The optional sprint label must not delay the task board.
        if (!archived) void api.studentOverview(selected).then(({ currentSprint }) => {
          if (active && current === requestVersion.current) {
            setActiveSprint(currentSprint?.status === 'ACTIVE' ? currentSprint.name + ' · Active' : '')
          }
        }).catch(() => { if (active && current === requestVersion.current) setActiveSprint('') })
        const result = await getTaskBoard(selected, false)
        if (!active || current !== requestVersion.current || saving.current) return
        if (!result.data) throw new Error(result.error || 'Unable to load tasks.')
        setBoard(result.data)
        setLoadError('')
      } catch (reason) {
        if (active && current === requestVersion.current) setLoadError(reason instanceof Error ? reason.message : 'Unable to load tasks.')
      }
    }
    // Another tab may have claimed a task while this list was open.
    function refresh() { if (!saving.current) void load() }
    refresh()
    window.addEventListener('focus', refresh)
    return () => { active = false; requestVersion.current = 0; window.removeEventListener('focus', refresh) }
  }, [selected, retry, archived])

  const available = board?.tasks.filter((task) => task.assigneeId === myId || (!archived && isAvailableTask(task))) ?? []
  const groups = groupTasks(available, myId, query, isAvailableTask)
  const found = groups.flatMap((group) => group.items)
  const needle = query.trim()
  const open = found.find((task) => task.id === openId)
  const menu = !!open && menuId === open.id
  const claiming = open && !archived && isAvailableTask(open) ? open : undefined
  const detail = claiming ? undefined : open

  useEffect(() => {
    if (detail && window.innerWidth <= 1000) panel.current?.scrollIntoView({ block: 'start' })
  }, [detail])

  const show = useCallback((id: string | null) => {
    const next = new URLSearchParams(params)
    next.set('tab', 'tasks')
    if (id) next.set('task', id)
    else next.delete('task')
    setParams(next, { replace: Boolean(openId) })
    setMenuId(null)
    setError('')
  }, [params, setParams, openId])

  const cancelClaim = useCallback(() => show(null), [show])

  async function save(task: TaskItem, action: StudentTaskAction) {
    if (saving.current || archived || task.status === TASK_STATUS_LABELS.complete) return
    if (action.kind === 'status' && (task.assigneeId !== myId || !confirmProgress(action.status))) return
    saving.current = true
    const version = ++requestVersion.current
    setPending(action.kind === 'claim' ? 'Claiming task…' : 'Saving status…')
    setMenuId(null)
    setError('')
    setConflict(null)
    setClaimed(null)
    setFeedback('')
    try {
      const result = await saveStudentTask(selected, task.id, myId, action)
      if (version !== requestVersion.current) return
      if (!result.data) throw new Error(result.error || 'Unable to update this task.')
      const saved = result.data
      setBoard((current) => current && { ...current, tasks: current.tasks.map((item) => item.id === saved.id ? saved : item) })
      window.dispatchEvent(new Event('agile-task-board-updated'))
      if (action.kind === 'claim') {
        setClaimed(saved)
        show(null)
      } else {
        setFeedback(saved.key + ' updated to ' + label(saved.status) + '.')
      }
    } catch (reason) {
      // Once another student claims a task, its details are no longer readable.
      // Reconcile against the signed-in student's permitted list instead.
      const fresh = await getTaskBoard(selected, false)
      if (version !== requestVersion.current) return
      if (!fresh.data) {
        setLoadError(fresh.error || 'Unable to reload tasks.')
        return
      }
      setBoard(fresh.data)
      const latest = fresh.data.tasks.find((item) => item.id === task.id)
      if (action.kind === 'claim' && latest?.assigneeId === myId) {
        setClaimed(latest)
        show(null)
      } else if (action.kind === 'claim' && (!latest || (latest.assigneeId !== myId && !isAvailableTask(latest)))) {
        show(null)
        setConflict(task.key)
      } else {
        if (!latest || latest.assigneeId !== task.assigneeId) show(null)
        setError(reason instanceof Error ? reason.message : 'Unable to update this task.')
      }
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
    <div className={detail ? 'st st-open' : 'st'}>
      <div className="st-main">
        <div className="st-head">
          <h2>Tasks</h2>
          {activeSprint && <span className="st-sprint">{activeSprint}</span>}
        </div>
        {error && !claiming && <p className="inline-error" role="alert">{error}</p>}
        {feedback && <p className="st-toast" role="status"><Check aria-hidden="true" />{feedback}</p>}
        {claimed && (
          <div className="st-toast" role="status">
            <Check aria-hidden="true" />
            <div>
              <strong>Task claimed</strong>
              <p>{claimed.key} is now in My tasks.</p>
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => setClaimed(null)}><X aria-hidden="true" /></button>
          </div>
        )}
        {conflict && (
          <div className="st-toast st-alert" role="alert">
            <Info aria-hidden="true" />
            <div>
              <strong>Task already claimed</strong>
              <p>{conflict} is no longer available to claim. The task list has been refreshed.</p>
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => setConflict(null)}><X aria-hidden="true" /></button>
          </div>
        )}
        {openId && !available.some((task) => task.id === openId) && (
          <p role="status">This task is unavailable. <button type="button" onClick={() => show(null)}>Dismiss</button></p>
        )}
        <div aria-busy={!!pending}>
          {!available.length ? (
            <div className="st-blank">
              <span className="st-blank-icon"><Inbox aria-hidden="true" /></span>
              <h3>No tasks yet</h3>
              <p>{archived ? 'You have no assigned tasks in this archived project.' :
                'You have no assigned tasks, and there are no open tasks to claim in ' + projectTitle + '. New tasks will appear here.'}</p>
            </div>
          ) : groups.filter((group) => !archived || group.title === 'My tasks').map((group) => (
            <section key={group.title}>
              <h3>{group.title} <span className="st-count">{group.items.length}</span></h3>
              <div className="st-table">
                <div className="st-columns"><span>Key</span><span>Task</span><span>Status</span></div>
                {[...group.items].sort((a, b) => Number(b.id === claimed?.id) - Number(a.id === claimed?.id)).map((task) => (
                  <button type="button" key={task.id} disabled={!!pending} className={`st-row${task.id === openId ? ' selected' : ''}${task.id === claimed?.id ? ' claimed' : ''}`} onClick={() => show(task.id)}>
                    <b>{task.key}</b><span className="st-title">{task.title}</span>{badge(task.status)}
                  </button>
                ))}
                {!group.items.length && <p className="st-empty">{needle ? 'No matching tasks.' : 'No tasks here yet.'}</p>}
              </div>
            </section>
          ))}
        </div>
      </div>

      {claiming && (
        <Modal title="Claim this task?" labelledBy="claim-title" className="claim-modal" busy={!!pending}
          subtitle={[projectTitle, claiming.sprintName].filter(Boolean).join(' · ')} onClose={cancelClaim}>
          <div className="claim-body">
            <div className="claim-card">
              <div className="claim-line"><b>{claiming.key}</b>{badge(claiming.status)}</div>
              <h3>{claiming.title}</h3>
              {claiming.description && <p>{claiming.description}</p>}
              <TaskInfo task={claiming} />
              <div className="claim-line claim-assign"><span>Assign to</span><span className="claim-person"><i aria-hidden="true">{initial(user.name)}</i>{user.name}</span></div>
            </div>
            <p>The task will move to My tasks and will no longer be available for teammates to claim.</p>
            {error && <p className="inline-error" role="alert">{error}</p>}
          </div>
          <div className="modal-footer claim-footer">
            <button type="button" className="button button-secondary" disabled={!!pending} onClick={cancelClaim}>Cancel</button>
            <button type="button" className="claim-confirm" disabled={!!pending} onClick={() => void save(claiming, { kind: 'claim' })}>{pending || 'Claim task'}</button>
          </div>
        </Modal>
      )}

      {detail && (
        <aside ref={panel} className="st-panel" aria-label="Task details">
          <button type="button" className="st-close" aria-label="Close" disabled={!!pending} onClick={() => show(null)}><X /></button>
          <span className="st-key">{detail.key}</span>
          <h4>{detail.title}</h4>
          <span className={tone(detail.status)}>{label(detail.status)}</span>
          <div className="st-block"><strong>Description</strong><p>{detail.description || 'No description provided.'}</p></div>
          <div className="st-field"><Users /><strong>Assignee</strong><span className="st-chip">{board.assignees.find((person) => person.id === detail.assigneeId)?.name ?? (detail.assigneeId === myId ? user.name : 'Unassigned')}</span></div>
          <div className="st-field"><Tag /><strong>Sprint</strong><span className="st-chip">{detail.sprintName ?? 'Backlog'}</span></div>

          <TaskInfo task={detail} />
          {pending && <span role="status">{pending}</span>}

          {detail.status === TASK_STATUS_LABELS.complete && <small>Done · This task is read-only.</small>}
          {!archived && detail.status !== TASK_STATUS_LABELS.complete && detail.assigneeId === myId && (
            <div className="st-drop">
              <button type="button" aria-label={'Update status, currently ' + label(detail.status)} disabled={!!pending} aria-expanded={menu} onClick={() => setMenuId(menu ? null : detail.id)}>{label(detail.status)}<ChevronDown /></button>
              {menu && (
                <ul>
                  {Object.values(TASK_STATUS_LABELS).map((status) => (
                    <li key={status}>
                      <button type="button" aria-pressed={status === detail.status} disabled={!!pending || status === detail.status || status === TASK_STATUS_LABELS.changesRequested}
                        onClick={() => void save(detail, { kind: 'status', status, previous: detail.status })}>
                        {label(status)}{status === detail.status && <Check />}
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
