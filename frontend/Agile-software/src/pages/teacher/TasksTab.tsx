import { useCallback, useState } from 'react'
import { X } from 'lucide-react'
import { api, date, label } from '../../api/workspace'
import SearchInput from '../../components/common/SearchInput'
import RequestState from '../../components/common/RequestState'
import { useResource } from '../../components/common/useResource'

function TaskDetails({ projectId, taskId, onClose, onStory }: { projectId: string; taskId: string; onClose: () => void; onStory: (storyId: string) => void }) {
  const load = useCallback(() => api.task(projectId, taskId), [projectId, taskId])
  const task = useResource(load)
  const data = task.data
  return <aside className="panel-card task-detail"><div className="panel-heading"><h2>Task details</h2><button className="icon-button" aria-label="Close task details" onClick={onClose}><X size={20}/></button></div>
    <RequestState {...task} retry={task.reload}/>
    {data && <><p className="muted">{data.key}</p><h3>{data.title}</h3><span className="status-pill status-active">{label(data.status)}</span><dl className="task-fields">
      <dt>User story</dt><dd>{data.story ? <button className="document-link" onClick={() => onStory(data.story!.id)}>{data.story.key} {data.story.title}</button> : 'Not linked'}</dd>
      <dt>Description</dt><dd className="preserve-text">{data.description || 'No description'}</dd>
      <dt>Assignee</dt><dd>{data.assignee?.name ?? 'Unassigned'}</dd>
      <dt>Priority</dt><dd>{label(data.priority)}</dd>
      <dt>Sprint</dt><dd>{data.sprint?.name ?? 'Not in a sprint'}</dd>
      <dt>Due date</dt><dd>{date(data.dueDate)}</dd>
    </dl></>}
  </aside>
}

export default function TasksTab({ projectId, onStory }: { projectId: string; onStory: (storyId: string) => void }) {
  const load = useCallback(() => api.tasks(projectId), [projectId])
  const tasks = useResource(load)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [assignee, setAssignee] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const members = new Map(tasks.data?.flatMap((task) => task.assignee ? [[task.assignee.id, task.assignee.name] as const] : []))
  const shown = tasks.data?.filter((task) => `${task.key} ${task.title}`.toLowerCase().includes(query.toLowerCase()) && (!status || task.status === status) && (!assignee || (assignee === 'unassigned' ? !task.assigneeId : assignee === task.assigneeId))) ?? []
  return <div className="feature-page"><div className="page-heading"><h1>Tasks</h1></div><div className={selected ? 'task-grid' : ''}>
    <section className="panel-card"><div className="table-toolbar">
      <SearchInput id="task-search" value={query} onChange={setQuery} placeholder="Search tasks…"/>
      <select className="text-input" aria-label="Task status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'CHANGES_REQUESTED', 'DONE'].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select>
      <select className="text-input" aria-label="Task assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="">All members</option><option value="unassigned">Unassigned</option>{[...members].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
    </div><RequestState {...tasks} retry={tasks.reload}/>
    {tasks.data && <div className="table-scroll"><table className="data-table"><thead><tr><th>Key</th><th>Task</th><th>Assignee</th><th>Status</th></tr></thead><tbody>{shown.map((task) => <tr key={task.id} className={selected === task.id ? 'selected-task' : ''}><td>{task.key}</td><td><button className="document-link" onClick={() => setSelected(task.id)}>{task.title}</button></td><td>{task.assignee?.name ?? 'Unassigned'}</td><td>{label(task.status)}</td></tr>)}</tbody></table>{!shown.length && <p className="empty-state">No tasks found.</p>}</div>}
    </section>
    {selected && <TaskDetails key={selected} projectId={projectId} taskId={selected} onClose={() => setSelected(null)} onStory={onStory}/>}
  </div></div>
}
