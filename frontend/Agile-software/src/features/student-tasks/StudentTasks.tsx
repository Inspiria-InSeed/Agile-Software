import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, ChevronDown, Circle, Clock, Inbox, Info, Tag, Users, X } from 'lucide-react'
import { getTaskBoard, isAvailableTask, saveStudentTask, TASK_STATUS_LABELS, type StudentTaskAction, type TaskBoard } from '../../api/tasksApi'
import { getProjects } from '../../api/workspaceApi'
import type { TaskItem, TaskStatus, WorkspaceUser } from '../../types'
import Modal from '../../components/common/Modal'
import { api, initial, label as statusText } from '../../api/workspace'
import { groupTasks, sharedSprint } from './claimTaskModel'
import './StudentTasks.css'

const tone = (status: string) => `st-badge st-${status.toLowerCase().replace(/ /g, '-')}`
const label = (status: TaskStatus) => status === TASK_STATUS_LABELS.complete ? 'Done' : status
function badge(status: TaskStatus) {
  const Icon = status === TASK_STATUS_LABELS.todo ? Circle : status === TASK_STATUS_LABELS.complete ? Check : Clock
  return <span className={tone(status)}><Icon aria-hidden="true" />{label(status)}</span>
}
export default function StudentTasks({ projectId, user, query, archived }: { archived: boolean; projectId: string; user: WorkspaceUser; query: string }) {
  const [params, setParams] = useSearchParams()
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([])
  const selected = projectId
  const [activeSprint, setActiveSprint] = useState('')
  const [board, setBoard] = useState<TaskBoard | null>(null)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [pending, setPending] = useState('')
  const saving = useRef(false)
  const panel = useRef<HTMLElement>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
    const [claimed, setClaimed] = useState<TaskItem | null>(null)
  const [conflict, setConflict] = useState<{ key: string; name: string } | null>(null)
  const openId = params.get('task')
  const myId = user.id

  useEffect(() => {
    let active = true
    let version = 0
    // The sprint label is optional, so a failure here must not block the task list.
    api.overview(selected).then(({ currentSprint }) => {
      if (active) setActiveSprint(currentSprint ? `${currentSprint.name} · ${statusText(currentSprint.status)}` : '')
    }).catch(() => undefined)
    async function load() {
      const current = ++version
      try {
        const [list, result] = await Promise.all([getProjects(), getTaskBoard(selected, false)])
        if (!active || current !== version || saving.current) return
        if (!list.data || !result.data) throw new Error(list.error || result.error || 'Unable to load tasks.')
        setProjects(list.data)
        setBoard(result.data)
        setLoadError('')
      } catch (reason) {
        if (active && current === version) setLoadError(reason instanceof Error ? reason.message : 'Unable to load tasks.')
      }
    }
    // Another tab may have claimed a task while this list was open.
    function refresh() { if (!saving.current) void load() }
    refresh()
    window.addEventListener('focus', refresh)
    return () => { active = false; window.removeEventListener('focus', refresh) }
  }, [selected, retry])

  const available = board?.tasks.filter((task) => task.assigneeId === myId || isAvailableTask(task)) ?? []
  const groups = groupTasks(available, myId, query, isAvailableTask)
  const found = groups.flatMap((group) => group.items)
  const needle = query.trim()
  const sprint = activeSprint || sharedSprint(found)
  const open = found.find((task) => task.id === openId)
  const menu = !!open && menuId === open.id
  const claiming = open && !archived && isAvailableTask(open) ? open : undefined
  const detail = claiming ? undefined : open
  const projectTitle = projects.find((project) => project.id === selected)?.title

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
    if (saving.current) return
    saving.current = true
    setPending(action.kind === 'claim' ? 'Claiming task…' : 'Saving status…')
    setMenuId(null)
    setError('')
    setConflict(null)
    try {
      const result = await saveStudentTask(selected, task.id, myId, action)
      if (!result.data) throw new Error(result.error || 'Unable to update this task.')
      const saved = result.data
      setBoard((current) => current && { ...current, tasks: current.tasks.map((item) => item.id === saved.id ? saved : item) })
      window.dispatchEvent(new Event('agile-task-board-updated'))
            if (action.kind === 'claim') {
        setClaimed(saved)
        show(null)
      }
    } catch (reason) {
      // A failed claim may mean a teammate got there first, so check who has the task now.
      const latest = action.kind === 'claim' ? await api.task(selected, task.id).catch(() => null) : null
      if (latest?.assigneeId && latest.assigneeId !== myId) {
        setClaimed(null)
        show(null)
        setConflict({ key: task.key, name: latest.assignee?.name ?? 'A teammate' })
      } else {
        setError(reason instanceof Error ? reason.message : 'Unable to update this task.')
      }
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
    <div className={detail ? 'st st-open' : 'st'}>
      <div className="st-main">
        <div className="st-head">
          <h2>Tasks</h2>
          {sprint && <span className="st-sprint">{sprint}</span>}
        </div>
        {error && <p className="inline-error" role="alert">{error}</p>}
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
              <p>{conflict.name} claimed {conflict.key} first. The available list has been updated.</p>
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
              <p>You have no assigned tasks, and there are no open tasks to claim in {projectTitle ?? 'this project'}. New tasks will appear here.</p>
            </div>
          ) : groups.map((group) => (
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
          <div className="st-block"><strong>Description</strong><p>{detail.description}</p></div>
          <div className="st-field"><Users /><strong>Assignee</strong><span className="st-chip">{board.assignees.find((person) => person.id === detail.assigneeId)?.name ?? (detail.assigneeId === myId ? user.name : 'Unassigned')}</span></div>
          <div className="st-field"><Tag /><strong>Sprint</strong><span className="st-chip">{detail.sprintName ?? 'Backlog'}</span></div>

          {pending && <span role="status">{pending}</span>}

          {!archived && detail.assigneeId === myId && (
            <div className="st-drop">
              <button type="button" disabled={!!pending} aria-expanded={menu} onClick={() => setMenuId(menu ? null : detail.id)}>{label(detail.status)}<ChevronDown /></button>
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
