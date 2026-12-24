import { useState } from 'react'
import { Calendar, FileText, Layers, Search, User, X } from 'lucide-react'
import './TasksTab.css'

// TODO (backend): replace this sample data with API calls
const tasks = [
  { key: 'AS-04', title: 'Design login page', assignee: 'Ananya Roy', status: 'Done', text: 'Design the login page for teachers and students.', dates: '21 – 22 Dec 2026' },
  { key: 'AS-05', title: 'Design teacher workspace', assignee: 'Priya Das', status: 'In progress', text: 'Design the teacher workspace with project creation, team availability and registered student count.', dates: '21 – 25 Dec 2026' },
  { key: 'AS-06', title: 'Connect project API', assignee: 'Soham Kundu', status: 'To do', text: 'Connect the project screens to the backend API.', dates: '21 – 25 Dec 2026' },
  { key: 'AS-07', title: 'Design team management', assignee: 'Kavya Sen', status: 'To do', text: 'Design the screens for managing student teams.', dates: '21 – 25 Dec 2026' },
]

const badge = (status: string) => `tk-badge ${status.toLowerCase().replace(' ', '-')}`

export default function TasksTab({ onStory }: { onStory: () => void }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [member, setMember] = useState('')
  const [openKey, setOpenKey] = useState('AS-05')
  const open = tasks.find((t) => t.key === openKey)
  const shown = tasks.filter((t) =>
    `${t.key} ${t.title}`.toLowerCase().includes(query.toLowerCase()) &&
    (!status || t.status === status) &&
    (!member || t.assignee === member),
  )

  return (
    <section className="tk">
      <div className="tk-left">
        <h2>Tasks</h2>
        <div className="tk-filters">
          <label className="tk-search">
            <Search />
            <input placeholder="Search tasks..." value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option>To do</option>
            <option>In progress</option>
            <option>Done</option>
          </select>
          <select aria-label="Member" value={member} onChange={(e) => setMember(e.target.value)}>
            <option value="">All members</option>
            {tasks.map((t) => <option key={t.assignee}>{t.assignee}</option>)}
          </select>
        </div>

        <div className="tk-table">
          <div className="tk-row tk-th"><span>Key</span><span>Task</span><span>Assignee</span><span>Status</span></div>
          {shown.map((t) => (
            <div key={t.key} className={t.key === openKey ? 'tk-row selected' : 'tk-row'}>
              <span>{t.key}</span>
              <button type="button" onClick={() => setOpenKey(t.key)}>{t.title}</button>
              <span>{t.assignee}</span>
              <span className={badge(t.status)}>{t.status}</span>
            </div>
          ))}
          {shown.length === 0 && <div className="tk-row">No tasks found.</div>}
        </div>
      </div>

      {open && (
        <aside className="tk-panel">
          <button type="button" className="tk-close" aria-label="Close" onClick={() => setOpenKey('')}><X /></button>
          <span className="tk-key">{open.key}</span>
          <h3>{open.title}</h3>
          <span className={badge(open.status)}>{open.status}</span>
          <div className="tk-item"><FileText /><div><b>User story</b>
            <button type="button" onClick={onStory}>AS-01 Create and manage projects</button></div></div>
          <div className="tk-item"><FileText /><div><b>Description</b>{open.text}</div></div>
          <div className="tk-item"><User /><div><b>Assignee</b>{open.assignee}</div></div>
          <div className="tk-item"><Layers /><div><b>Sprint</b>Sprint 01</div></div>
          <div className="tk-item"><Calendar /><div><b>Dates</b>{open.dates}</div></div>
        </aside>
      )}
    </section>
  )
}
