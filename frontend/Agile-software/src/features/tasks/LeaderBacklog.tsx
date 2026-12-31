import { Circle, Plus, RefreshCw, UserRound } from 'lucide-react'
import type { AssigneeOption, TaskItem } from '../../types'
import { backlogRows } from './leaderBacklogModel'
import PriorityCell from './PriorityCell'
import './LeaderBacklog.css'

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')

export function NoActiveSprint({ canCreate, onCreate }: { canCreate: boolean; onCreate: () => void }) {
  return (
    <>
      <h2 className="lb-heading">Tasks</h2>
      <section className="lb-empty">
        <span className="lb-empty-icon" aria-hidden="true"><RefreshCw /></span>
        <h3>No active sprint</h3>
        <p>{canCreate ? 'Create a sprint and choose work from the project backlog to get started.' : 'This project has no active sprint.'}</p>
        {canCreate && <button type="button" onClick={onCreate}><Plus aria-hidden="true" />Create sprint</button>}
      </section>
    </>
  )
}

export function BacklogTable({ tasks, people, selectedId, onOpen }: {
  tasks: TaskItem[]
  people: AssigneeOption[]
  selectedId?: string
  onOpen: (task: TaskItem) => void
}) {
  const rows = backlogRows(tasks, people)
  return (
    <section className="lb-backlog">
      <h2 className="lb-heading">Project backlog <span className="lb-count">{rows.length}</span></h2>
      <div className="lb-box">
        <table className="lb-table">
          <thead><tr><th>Key</th><th>Task</th><th>Assignee</th><th>Status</th><th>Priority</th></tr></thead>
          <tbody>
            {rows.map(({ task, assignee, tone }) => (
              <tr key={task.id} aria-current={task.id === selectedId ? 'true' : undefined}>
                <td><button type="button" onClick={() => onOpen(task)}>{task.key}</button></td>
                <td><button type="button" onClick={() => onOpen(task)}>{task.title}</button></td>
                <td>
                  <span className="lb-person">
                    {assignee
                      ? <><i className={`lb-tone-${tone}`} aria-hidden="true">{initials(assignee)}</i>{assignee}</>
                      : <><UserRound aria-hidden="true" />Unassigned</>}
                  </span>
                </td>
                <td><span className="lb-status"><Circle aria-hidden="true" />{task.status === 'Complete' ? 'Done' : task.status}</span></td>
                <PriorityCell priority={task.priority} />
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="lb-none">The project backlog is empty.</p>}
      </div>
    </section>
  )
}
