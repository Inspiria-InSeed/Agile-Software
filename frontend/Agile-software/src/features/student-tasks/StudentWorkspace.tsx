import SearchInput from '../../components/common/SearchInput'
import ProjectSearch from './ProjectSearch'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, Calendar, CalendarRange, ChevronRight, FileText, House, PanelsTopLeft, Settings, SquareCheck, Users } from 'lucide-react'
import type { ProjectMetadata } from '../../types'
import './StudentWorkspace.css'

const tabs = [
  { name: 'Overview', icon: PanelsTopLeft },
  { name: 'User stories', icon: Bookmark },
  { name: 'Tasks', icon: SquareCheck },
  { name: 'Sprints', icon: CalendarRange },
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

const formatDate = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function StudentWorkspace({ project, teamName, userName, tab, onTab, query, onQuery, children, leader }: Props) {
  const initials = userName.split(' ').map((part) => part[0]).join('').slice(0, 2)
  const role = leader ? 'Team leader' : 'Student'
  const created = formatDate(project.createdAt)

  return (
    <div className="sw">
      <aside className="sw-side">
        <nav>
          <Link className="active" to="/workspace"><House />Workspace</Link>
          <Link to="/settings"><Settings />Settings</Link>
        </nav>
        <div className="sw-user"><span className="sw-avatar">{initials}</span><span>{userName}<small>{role}</small></span></div>
      </aside>

      <div className="sw-main">
        <header className="sw-top">
          <span className="sw-crumb"><Link to="/workspace">Workspace</Link><ChevronRight /><b>{project.title}</b></span>
          {!leader && tab === 'Tasks'
            ? <SearchInput id="student-task-search" value={query} onChange={onQuery} placeholder="Search tasks by key or title" />
            : <ProjectSearch />}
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
                {created && <span><Calendar />Created {created}</span>}
                <span><Users />{teamName} · {leader ? 'Team leader' : 'Student'}</span>
              </div>
            </div>
          </div>
          <nav className="sw-tabs">
            {tabs.filter((item) => leader || (item.name !== 'User stories' && item.name !== 'Sprints')).map(({ name, icon: Icon }) => (
              <button type="button" key={name} className={tab === name ? 'active' : ''} onClick={() => onTab(name)}><Icon />{name}</button>
            ))}
          </nav>
          {children}
        </div>
      </div>
    </div>
  )
}