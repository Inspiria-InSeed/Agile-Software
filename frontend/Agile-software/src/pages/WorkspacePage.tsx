// Workspace route coordinates project tabs and delegates each feature panel to its own boundary.
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, Check, ChevronDown, ChevronUp, CircleDot, FileText, Plus, Users } from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import SectionErrorBoundary from '../components/common/SectionErrorBoundary'
import Modal from '../components/common/Modal'
import WorkspaceTeams from '../features/workspace-teams/WorkspaceTeams'
import Documentation from '../features/documentation/Documentation'

type ProjectTab = 'Overview' | 'User stories' | 'Tasks' | 'Teams' | 'Documentation'
type ProjectItemKind = 'Task' | 'User story'

interface ProjectItem {
  id: string
  title: string
  owner: string
  status: string
}

const initialStories: ProjectItem[] = [
  { id: 'story-1', title: 'As a student, I can join my project team', owner: 'Ananya Roy', status: 'In progress' },
  { id: 'story-2', title: 'As a teacher, I can assign a team to a project', owner: 'Priya Das', status: 'Ready' },
  { id: 'story-3', title: 'As a team member, I can view project documentation', owner: 'Soham Kundu', status: 'Backlog' },
]

const initialTasks: ProjectItem[] = [
  { id: 'task-1', title: 'Set up project workspace', owner: 'Teacher', status: 'Complete' },
  { id: 'task-2', title: 'Plan the first sprint', owner: 'Team Alpha', status: 'In progress' },
  { id: 'task-3', title: 'Review project requirements', owner: 'Team Alpha', status: 'To do' },
]

// Summarizes project status and gives quick access to activity and task actions.
function ProjectOverview({ tasks, assignedTeamName, onAddTask }: { tasks: ProjectItem[]; assignedTeamName: string | null; onAddTask: () => void }) {
  const [summaryExpanded, setSummaryExpanded] = useState(true)
  const [showAllActivity, setShowAllActivity] = useState(false)
  return (
    <div className="overview-grid">
      <SectionErrorBoundary section="Project summary">
        <section className="panel-card project-summary">
          <div className="panel-heading"><div><h2>Project summary</h2><p className="muted">A snapshot of the work in this project.</p></div><button className="icon-button" type="button" aria-label="Toggle project summary details" aria-expanded={summaryExpanded} onClick={() => setSummaryExpanded((expanded) => !expanded)}>{summaryExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</button></div>
          {summaryExpanded && <>
            <div className="summary-stats">
              <div className="summary-stat"><span className="summary-stat-icon blue"><CircleDot size={18} /></span><span><small>Project status</small><strong>In progress</strong></span></div>
              <div className="summary-stat"><span className="summary-stat-icon amber"><CalendarDays size={18} /></span><span><small>Created on</small><strong className="numeric-date">21 Dec 2026</strong></span></div>
              <div className="summary-stat"><span className="summary-stat-icon lavender"><Users size={18} /></span><span><small>Assigned team</small><strong>{assignedTeamName ?? 'Unassigned'}</strong></span></div>
            </div>
            <div className="project-progress"><div><span>Project progress</span><strong>50%</strong></div><span className="progress-track"><i style={{ width: '50%' }} /></span></div>
          </>}
        </section>
      </SectionErrorBoundary>
      <SectionErrorBoundary section="Project activity">
        <section className="panel-card activity-card">
          <div className="panel-heading"><div><h2>Recent activity</h2><p className="muted">Latest updates from the team</p></div><button className="icon-button" type="button" aria-label={showAllActivity ? 'Show recent activity only' : 'View all activity'} aria-expanded={showAllActivity} onClick={() => setShowAllActivity((expanded) => !expanded)}><ArrowUpRight size={18} /></button></div>
          <div className="activity-item"><span className="activity-dot" /><span><strong>Project created</strong><small>Agile Software was created by Tara Kumar</small></span><time>21 Dec</time></div>
          <div className="activity-item"><span className="activity-dot activity-dot-gold" /><span><strong>Team assigned</strong><small>Team Alpha is now working on this project</small></span><time>22 Dec</time></div>
          <div className="activity-item"><span className="activity-dot activity-dot-green" /><span><strong>Project is in progress</strong><small>Work has started on the project</small></span><time>Today</time></div>
          {showAllActivity && <>
            <div className="activity-item"><span className="activity-dot" /><span><strong>Project requirements added</strong><small>Project Requirements.pdf was added to documentation</small></span><time>21 Dec</time></div>
            <div className="activity-item"><span className="activity-dot activity-dot-gold" /><span><strong>Sprint plan uploaded</strong><small>Sprint Plan.docx was added by Priya Das</small></span><time>22 Dec</time></div>
          </>}
        </section>
      </SectionErrorBoundary>
      <SectionErrorBoundary section="Project tasks">
        <section className="panel-card task-card">
          <div className="panel-heading"><div><h2>Project tasks</h2><p className="muted">Keep your next steps in view.</p></div><button type="button" className="button button-secondary button-compact" onClick={onAddTask}><Plus size={15} />Add task</button></div>
          {tasks.slice(0, 3).map((task) => <div className="task-row" key={task.id}><span className={`task-check${task.status === 'Complete' ? '' : ' pending'}`}>{task.status === 'Complete' && <Check size={14} />}</span><span><strong>{task.title}</strong><small>{task.owner}</small></span><span className={`task-label${task.status === 'Complete' ? ' complete' : ''}`}>{task.status}</span></div>)}
        </section>
      </SectionErrorBoundary>
      <SectionErrorBoundary section="Project files">
        <section className="panel-card quick-docs-card">
          <div className="panel-heading"><div><h2>Project files</h2><p className="muted">Documentation attached to this project.</p></div><span className="doc-icon"><FileText size={17} /></span></div>
          <div className="quick-file"><span className="doc-icon"><FileText size={17} /></span><span><strong>Agile Software brief</strong><small>PDF document · 21 Dec 2026</small></span><ArrowUpRight size={16} /></div>
          <div className="quick-file"><span className="doc-icon"><FileText size={17} /></span><span><strong>Sprint planning notes</strong><small>DOCX document · 22 Dec 2026</small></span><ArrowUpRight size={16} /></div>
        </section>
      </SectionErrorBoundary>
    </div>
  )
}

// Lists locally managed user stories and opens the shared creation dialog.
function UserStoriesView({ stories, onAdd }: { stories: ProjectItem[]; onAdd: () => void }) {
  return (
    <SectionErrorBoundary section="User stories tab">
      <section className="panel-card">
        <div className="panel-heading feature-list-heading"><div><h2>User stories</h2><p className="muted">Stories for the Agile Software project.</p></div><button type="button" className="button button-primary" onClick={onAdd}><Plus size={16} />Add user story</button></div>
        <SectionErrorBoundary section="User stories table">
          <div className="table-scroll"><table className="data-table"><thead><tr><th>User story</th><th>Owner</th><th>Status</th></tr></thead><tbody>{stories.map((story) => <tr key={story.id}><td>{story.title}</td><td>{story.owner}</td><td><span className={`status-pill ${story.status === 'In progress' ? 'status-occupied' : 'status-free'}`}>{story.status}</span></td></tr>)}</tbody></table></div>
        </SectionErrorBoundary>
      </section>
    </SectionErrorBoundary>
  )
}

// Lists project tasks and exposes the same task-creation flow as the overview.
function ProjectTasksView({ tasks, onAdd }: { tasks: ProjectItem[]; onAdd: () => void }) {
  return (
    <SectionErrorBoundary section="Tasks tab">
      <section className="panel-card">
        <div className="panel-heading feature-list-heading"><div><h2>Tasks</h2><p className="muted">Track project work and assignments.</p></div><button type="button" className="button button-primary" onClick={onAdd}><Plus size={16} />Add task</button></div>
        <SectionErrorBoundary section="Tasks table">
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Task</th><th>Assigned to</th><th>Status</th></tr></thead><tbody>{tasks.map((task) => <tr key={task.id}><td>{task.title}</td><td>{task.owner}</td><td><span className="role-badge">{task.status}</span></td></tr>)}</tbody></table></div>
        </SectionErrorBoundary>
      </section>
    </SectionErrorBoundary>
  )
}

// Validates a task/story title and returns the new item to page-local state.
function CreateProjectItemModal({ kind, onClose, onCreate }: { kind: ProjectItemKind; onClose: () => void; onCreate: (title: string) => void }) {
  const [title, setTitle] = useState('')
  return (
    <SectionErrorBoundary section={`Create ${kind.toLowerCase()} dialog`}>
      <Modal title={`Add ${kind.toLowerCase()}`} subtitle="Agile Software (AS)" onClose={onClose} labelledBy="workspace-create-project-item-title">
        <form className="modal-body" onSubmit={(event) => { event.preventDefault(); if (title.trim()) onCreate(title.trim()) }}>
          <label className="field-label" htmlFor="workspace-project-item-title">{kind} title <span className="required-mark">*</span></label>
          <input id="workspace-project-item-title" className="text-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={kind === 'Task' ? 'Enter a task title' : 'Enter a user story'} autoFocus />
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={!title.trim()}>Add {kind.toLowerCase()}</button></footer>
        </form>
      </Modal>
    </SectionErrorBoundary>
  )
}

// Copies the current project URL and keeps clipboard failures visible to the user.
function ShareProjectModal({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const projectUrl = `${window.location.origin}/workspace`
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(projectUrl)
      setCopied(true)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? `Could not copy link: ${reason.message}` : 'Could not copy the project link.')
    }
  }
  return (
    <SectionErrorBoundary section="Share project dialog">
      <Modal title="Share project" subtitle="Agile Software (AS)" onClose={onClose} labelledBy="workspace-share-project-title">
        <div className="modal-body">
          <p className="muted">Copy this link to share the project workspace.</p>
          <label className="field-label" htmlFor="workspace-share-project-url">Project link</label>
          <input id="workspace-share-project-url" className="text-input" value={projectUrl} readOnly onFocus={(event) => event.currentTarget.select()} />
          {copied && <p className="success-message" role="status">Project link copied.</p>}
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Close</button><button type="button" className="button button-primary" onClick={() => void copyLink()}>Copy link</button></footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

export default function WorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [assignedTeamName, setAssignedTeamName] = useState<string | null>('Team Alpha')
  const [tasks, setTasks] = useState(initialTasks)
  const [stories, setStories] = useState(initialStories)
  const [creatingItem, setCreatingItem] = useState<ProjectItemKind | null>(null)
  const [sharingProject, setSharingProject] = useState(false)
  const tabValue = searchParams.get('tab')
  const tab: ProjectTab = tabValue === 'user-stories' ? 'User stories' : tabValue === 'tasks' ? 'Tasks' : tabValue === 'teams' ? 'Teams' : tabValue === 'documentation' ? 'Documentation' : 'Overview'
  const tabs: ProjectTab[] = ['Overview', 'User stories', 'Tasks', 'Teams', 'Documentation']
  const handleAssignmentChange = useCallback((team: { name: string } | null) => setAssignedTeamName(team?.name ?? null), [])
  function createItem(title: string) {
    if (!creatingItem) return
    const item: ProjectItem = {
      id: crypto.randomUUID(),
      title,
      owner: 'Teacher',
      status: creatingItem === 'Task' ? 'To do' : 'Backlog',
    }
    if (creatingItem === 'Task') setTasks((current) => [...current, item])
    else setStories((current) => [...current, item])
    setCreatingItem(null)
  }
  return (
    <AppShell>
      <div className="project-header">
        <div className="project-heading-main"><span className="project-code">AS</span><div><h1>Agile Software</h1><p className="project-subtitle">Agile project management workspace for student teams.</p><div className="project-metadata"><span className="status-pill status-progress"><CircleDot size={13} />In progress</span><span><CalendarDays size={14} />Created 21 Dec 2026</span><span><Users size={14} />{assignedTeamName ?? 'Unassigned'}</span></div></div></div>
        <div className="project-header-actions"><button type="button" className="button button-secondary" onClick={() => setSharingProject(true)}>Share project</button><button type="button" className="button button-primary" onClick={() => { setSearchParams({ tab: 'tasks' }); setCreatingItem('Task') }}><Plus size={16} />New task</button></div>
      </div>
      <div className="project-tabs" role="tablist" aria-label="Project sections">
        {tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} className={`project-tab${tab === item ? ' active' : ''}`} onClick={() => setSearchParams(item === 'Overview' ? {} : { tab: item.toLowerCase().replace(' ', '-') })}>{item}{item === 'Documentation' && <span className="tab-count">3</span>}</button>)}
      </div>
      <div className="project-tab-content">
        {tab === 'Overview' && <SectionErrorBoundary section="Project overview"><ProjectOverview tasks={tasks} assignedTeamName={assignedTeamName} onAddTask={() => setCreatingItem('Task')} /></SectionErrorBoundary>}
        {tab === 'User stories' && <UserStoriesView stories={stories} onAdd={() => setCreatingItem('User story')} />}
        {tab === 'Tasks' && <ProjectTasksView tasks={tasks} onAdd={() => setCreatingItem('Task')} />}
        {tab === 'Teams' && <SectionErrorBoundary section="Workspace teams tab"><WorkspaceTeams onAssignmentChange={handleAssignmentChange} /></SectionErrorBoundary>}
        {tab === 'Documentation' && <SectionErrorBoundary section="Documentation tab"><Documentation /></SectionErrorBoundary>}
      </div>
      {creatingItem && <CreateProjectItemModal kind={creatingItem} onClose={() => setCreatingItem(null)} onCreate={createItem} />}
      {sharingProject && <ShareProjectModal onClose={() => setSharingProject(false)} />}
    </AppShell>
  )
}
