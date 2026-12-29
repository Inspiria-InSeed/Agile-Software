import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, FileText, House, Search, Settings, SquareCheck, Users } from 'lucide-react'
import type { ProjectMetadata } from '../../types'
import './StudentWorkspace.css'

const tabs = [
  { name: 'Overview', icon: FileText },
  { name: 'User stories', icon: Bookmark },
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
  leader?: boolean
}

export default function StudentWorkspace({ project, teamName, userName, tab, onTab, query, onQuery, children, leader }: Props) {
  const initials = userName.split(' ').map((part) => part[0]).join('').slice(0, 2)

  return (
    <div className="sw">
      <aside className="sw-side">
        <nav>
          <Link className="active" to="/workspace"><House />Workspace</Link>
          <Link to="/settings"><Settings />Settings</Link>
        </nav>
        <div className="sw-user"><span className="sw-avatar">{initials}</span><span>{userName}<small>{leader ? 'Team leader' : 'Student'}</small></span></div>
      </aside>

      <div className="sw-main">
        <header className="sw-top">
          <span className="sw-crumb">Workspace <i>/</i> <b>{project.title}</b></span>
          {!leader && tab === 'Tasks' && (
            <label><Search /><input type="search" aria-label="Search tasks" placeholder="Search tasks by key or title" value={query} onChange={(event) => onQuery(event.target.value)} /></label>
          )}
          <span className="sw-avatar">{initials}</span>
        </header>

        <div className="sw-body">
          <div className="sw-project">
            <span className="sw-code">{project.code}</span>
            <div>
              <h1>{project.title}</h1>
              <p>{project.description} · {teamName}</p>
            </div>
          </div>
          <nav className="sw-tabs">
            {tabs.filter((item) => leader || item.name !== 'User stories').map(({ name, icon: Icon }) => (
              <button type="button" key={name} className={tab === name ? 'active' : ''} onClick={() => onTab(name)}><Icon />{name}</button>
            ))}
          </nav>
          {children}
        </div>
      </div>
    </div>
  )
}
