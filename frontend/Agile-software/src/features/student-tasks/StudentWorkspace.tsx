import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CalendarDays, FileText, House, Search, Settings, SquareCheck, Users } from 'lucide-react'
import type { ProjectMetadata } from '../../types'
import './StudentWorkspace.css'

const tabs = [
  { name: 'Overview', icon: FileText },
  { name: 'Tasks', icon: SquareCheck },
  { name: 'Teams', icon: Users },
  { name: 'Documentation', icon: FileText },
] as const

export type StudentTab = (typeof tabs)[number]['name']

interface Props {
  project: ProjectMetadata
  teamName: string
  userName: string
  tab: string
  onTab: (tab: StudentTab) => void
  query: string
  onQuery: (value: string) => void
  children: ReactNode
}

export default function StudentWorkspace({ project, teamName, userName, tab, onTab, query, onQuery, children }: Props) {
  const initials = userName.split(' ').map((part) => part[0]).join('').slice(0, 2)
  const created = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${project.createdAt}T00:00:00`))

  return (
    <div className="sw">
      <aside className="sw-side">
        <nav>
          <Link className="active" to="/workspace"><House />Workspace</Link>
          <Link to="/settings"><Settings />Settings</Link>
        </nav>
        <div className="sw-user"><span className="sw-avatar">{initials}</span><span>{userName}<small>Student</small></span></div>
      </aside>

      <div className="sw-main">
        <header className="sw-top">
          <span className="sw-crumb">Workspace <i>/</i> <b>{project.title}</b></span>
          <label><Search /><input placeholder="Search my projects" value={query} onChange={(event) => onQuery(event.target.value)} /></label>
          <button type="button" aria-label="Notifications"><Bell /></button>
          <span className="sw-avatar">{initials}</span>
        </header>

        <div className="sw-body">
          <div className="sw-project">
            <span className="sw-code">{project.code}</span>
            <div>
              <h1>{project.title}</h1>
              <p>{project.description}</p>
              <div className="sw-meta">
                <span className="sw-pill">{project.status}</span>
                <span><CalendarDays />Created {created}</span>
                <span><Users />{teamName}</span>
              </div>
            </div>
          </div>
          <nav className="sw-tabs">
            {tabs.map(({ name, icon: Icon }) => (
              <button type="button" key={name} className={tab === name ? 'active' : ''} onClick={() => onTab(name)}><Icon />{name}</button>
            ))}
          </nav>
          {children}
        </div>
      </div>
    </div>
  )
}
