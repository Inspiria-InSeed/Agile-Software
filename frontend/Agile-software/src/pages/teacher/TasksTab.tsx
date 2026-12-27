import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { api, date, label } from '../../api/workspace'
import SearchInput from '../../components/common/SearchInput'
import RequestState from '../../components/common/RequestState'
import { useResource } from '../../components/common/useResource'

function TaskDetails({ projectId, taskId, onClose, onStory }: { projectId: string; taskId: string; onClose: () => void; onStory: (storyId: string) => void }) {
  const load = useCallback(() => api.task(projectId, taskId), [projectId, taskId])
  const task = useResource(load)
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    panel.current?.focus()
  }, [])
  const data = task.data
  return <aside ref={panel} tabIndex={-1} aria-label="Task details" className="panel-card task-detail" onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}><div className="panel-heading"><h2>Task details</h2><button className="icon-button" aria-label="Close task details" onClick={onClose}><X size={20}/></button></div>
    <RequestState {...task} retry={task.reload}/>
    {data && <><p className="muted">{data.key}</p><h3>{data.title}</h3><span className={`status-pill ${data.status === 'DONE' ? 'status-active' : data.status === 'IN_PROGRESS' ? 'status-progress' : ''}`}>{label(data.status)}</span><dl className="task-fields">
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
  const trigger = useRef<HTMLButtonElement>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const members = new Map(tasks.data?.flatMap((task) => task.assignee ? [[task.assignee.id, task.assignee.name] as const] : []))
  const shown = tasks.data?.filter((task) => `${task.key} ${task.title}`.toLowerCase().includes(query.toLowerCase()) && (!status || task.status === status) && (!assignee || (assignee === 'unassigned' ? !task.assigneeId : assignee === task.assigneeId))) ?? []
  return <div className="feature-page"><div className="page-heading"><h2>Tasks</h2></div><div className={selected ? 'task-grid' : ''}>
    <section className="panel-card"><div className="table-toolbar">
      <SearchInput id="task-search" value={query} onChange={setQuery} placeholder="Search tasks…"/>
      <select className="text-input" aria-label="Task status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'CHANGES_REQUESTED', 'DONE'].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select>
      <select className="text-input" aria-label="Task assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="">All members</option><option value="unassigned">Unassigned</option>{[...members].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
    </div><RequestState {...tasks} retry={tasks.reload}/>
    {tasks.data && <div className="table-scroll">
      <table className="data-table tasks-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Key</th>
            <th scope="col" role="columnheader">Task</th>
            <th scope="col" role="columnheader">Assignee</th>
            <th scope="col" role="columnheader">Status</th>
          </tr>
        </thead>
        <tbody role="rowgroup">{shown.map((task) =>
          <tr role="row" key={task.id} className={selected === task.id ? 'selected-task' : ''}>
            <td role="cell">{task.key}</td>
            <td role="cell" data-label="Task"><button className="document-link" onClick={(event) => { trigger.current = event.currentTarget; setSelected(task.id) }}>{task.title}</button></td>
            <td role="cell" data-label="Assignee">{task.assignee?.name ?? 'Unassigned'}</td>
            <td role="cell" data-label="Status">{label(task.status)}</td>
          </tr>)}
        </tbody>
      </table>
    {!shown.length && <p className="empty-state">No tasks found.</p>}</div>}
    </section>
    {selected && <TaskDetails key={selected} projectId={projectId} taskId={selected} onClose={() => { setSelected(null); requestAnimationFrame(() => trigger.current?.focus()) }} onStory={onStory}/>}
  </div></div>
}
