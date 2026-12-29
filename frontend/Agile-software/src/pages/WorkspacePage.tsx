// Project route loads workspace metadata and renders the selected feature in an isolated boundary.
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, Check, CircleDot, FileText, UserRound, Users } from 'lucide-react'
import { getDocuments } from '../api/docsApi'
import { getTaskBoard, TASK_STATUS_LABELS } from '../api/tasksApi'
import { getProjectTeamAssignment } from '../api/teamsApi'
import { getWorkspaceContext } from '../api/workspaceApi'
import AppShell from '../components/layout/AppShell'
import Modal from '../components/common/Modal'
import SectionErrorBoundary from '../components/common/SectionErrorBoundary'
import Documentation from '../features/documentation/Documentation'
import Tasks from '../features/tasks/Tasks'
import StudentTasks from '../features/student-tasks/StudentTasks'
import StudentWorkspace from '../features/student-tasks/StudentWorkspace'
import UserStories from '../features/user-stories/UserStories'
import WorkspaceTeams from '../features/workspace-teams/WorkspaceTeams'
import type { Documentation as DocumentationRecord, TaskItem, Team, WorkspaceContext } from '../types'

type ProjectTab = 'Overview' | 'User stories' | 'Tasks' | 'Teams' | 'Documentation'

function tabFromQuery(value: string | null): ProjectTab {
  if (value === 'user-stories') return 'User stories'
  if (value === 'tasks') return 'Tasks'
  if (value === 'teams') return 'Teams'
  if (value === 'documentation') return 'Documentation'
  return 'Overview'
}

function ProjectOverview({ context, assignedTeam, tasks, documents, onOpenTasks }: {
  context: WorkspaceContext
  assignedTeam: Team | null
  tasks: TaskItem[]
  documents: DocumentationRecord[]
  onOpenTasks: () => void
}) {
  const completeCount = tasks.filter((task) => task.status === TASK_STATUS_LABELS.complete).length
  const completionPercent = tasks.length ? Math.min(100, Math.round(completeCount / tasks.length * 100)) : 0
  return (
    <div className="overview-grid">
      <SectionErrorBoundary section="Project summary">
        <section className="panel-card project-summary">
          <div className="panel-heading"><div><h2>Project summary</h2><p className="muted">A snapshot of the work in this project.</p></div><span className="summary-stat-icon blue"><CircleDot size={18} /></span></div>
          <div className="summary-stats">
            <div className="summary-stat"><span className="summary-stat-icon blue"><CircleDot size={18} /></span><span><small>Project status</small><strong>{context.project.status}</strong></span></div>
            <div className="summary-stat"><span className="summary-stat-icon amber"><CalendarDays size={18} /></span><span><small>Created on</small><strong className="numeric-date">{new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${context.project.createdAt}T00:00:00`))}</strong></span></div>
            <div className="summary-stat"><span className="summary-stat-icon lavender"><Users size={18} /></span><span><small>Assigned team</small><strong>{assignedTeam?.name ?? 'Unassigned'}</strong></span></div>
          </div>
          <div className="project-progress"><div><span>Project progress</span><strong>{completionPercent}%</strong></div><span className="progress-track"><i style={{ width: `${completionPercent}%` }} /></span></div>
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project activity">
        <section className="panel-card activity-card">
          <div className="panel-heading"><div><h2>Recent activity</h2><p className="muted">Latest updates from the workspace</p></div><ArrowUpRight size={18} /></div>
          {context.activity.map((item) => <div className="activity-item" key={item.id}><span className={`activity-dot activity-dot-${item.tone}`} /><span><strong>{item.title}</strong><small>{item.description}</small></span><time>{item.dateLabel}</time></div>)}
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project tasks">
        <section className="panel-card task-card">
          <div className="panel-heading"><div><h2>Project tasks</h2><p className="muted">Keep your next steps in view.</p></div><button type="button" className="button button-secondary button-compact" onClick={onOpenTasks}>View tasks</button></div>
          {tasks.slice(0, 3).map((task) => {
            const assignee = assignedTeam?.members.find((member) => member.id === task.assigneeId)
            return <div className="task-row" key={task.id}><span className={`task-check${task.status === TASK_STATUS_LABELS.complete ? '' : ' pending'}`}>{task.status === TASK_STATUS_LABELS.complete && <Check size={14} />}</span><span><strong>{task.title}</strong><small>{assignee?.name ?? 'Unassigned'}</small></span><span className="task-label">{task.status}</span></div>
          })}
          {!tasks.length && <p className="empty-state">No tasks have been created.</p>}
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project files">
        <section className="panel-card quick-docs-card">
          <div className="panel-heading"><div><h2>Project files</h2><p className="muted">Documentation attached to this project.</p></div><span className="doc-icon"><FileText size={17} /></span></div>
          {documents.slice(0, 2).map((document) => <div className="quick-file" key={document.id}><span className="doc-icon"><FileText size={17} /></span><span><strong>{document.title}</strong><small>{document.uploadedAt}</small></span><ArrowUpRight size={16} /></div>)}
          {!documents.length && <p className="empty-state">No project documents are available.</p>}
        </section>
      </SectionErrorBoundary>
    </div>
  )
}

function ShareProjectModal({ context, onClose }: { context: WorkspaceContext; onClose: () => void }) {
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
      <Modal title="Share project" subtitle={`${context.project.title} (${context.project.code})`} onClose={onClose} labelledBy="workspace-share-project-title">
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
  const [context, setContext] = useState<WorkspaceContext | null>(null)
  const [assignedTeam, setAssignedTeam] = useState<Team | null>(null)
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [documents, setDocuments] = useState<DocumentationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sharingProject, setSharingProject] = useState(false)
  const tab = tabFromQuery(searchParams.get('tab'))
  const tabs: ProjectTab[] = ['Overview', 'User stories', 'Tasks', 'Teams', 'Documentation']

  const [query, setQuery] = useState('')

  const refreshTasks = useCallback(async (projectId: string) => {
    const result = await getTaskBoard(projectId)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to load project tasks.')
      return
    }
    setTasks(result.data.tasks)
  }, [])

  useEffect(() => {
    let active = true
    void Promise.all([getWorkspaceContext(), getProjectTeamAssignment(), getDocuments()]).then(async ([workspaceResult, teamResult, documentResult]) => {
      if (!active) return
      if (workspaceResult.error || !workspaceResult.data) {
        setError(workspaceResult.error ?? 'Unable to load workspace data.')
        setLoading(false)
        return
      }
      setError('')
      setContext(workspaceResult.data)
      if (teamResult.data) setAssignedTeam(teamResult.data.assignedTeam)
      if (documentResult.data) setDocuments(documentResult.data)
      const taskResult = await getTaskBoard(workspaceResult.data.project.id)
      if (!active) return
      if (taskResult.data) setTasks(taskResult.data.tasks)
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!context) return
    const updateTaskBoard = () => { void refreshTasks(context.project.id) }
    window.addEventListener('agile-task-board-updated', updateTaskBoard)
    return () => window.removeEventListener('agile-task-board-updated', updateTaskBoard)
  }, [context, refreshTasks])

  // Local testing only: ?student=<id> previews the student view
  const previewId = import.meta.env.DEV ? searchParams.get('student') : null
  const isStudent = Boolean(previewId) || context?.currentUser.role === 'Student'

  const changeTab = (nextTab: ProjectTab) => {
    setSearchParams(nextTab === 'Overview' ? {} : { tab: nextTab.toLowerCase().replace(' ', '-') })
  }
  if (isStudent && !loading && context) {
    const userName = assignedTeam?.members.find((member) => member.id === previewId)?.name ?? context.currentUser.name
    const keepPreview = (next: string) => setSearchParams(previewId ? { tab: next.toLowerCase(), student: previewId } : { tab: next.toLowerCase() })
    return (
      <StudentWorkspace project={context.project} teamName={assignedTeam?.name ?? 'Unassigned'} userName={userName} tab={tab} onTab={keepPreview} query={query} onQuery={setQuery}>
        {tab === 'Overview' && <ProjectOverview context={context} assignedTeam={assignedTeam} tasks={tasks} documents={documents} onOpenTasks={() => keepPreview('Tasks')} />}
        {tab === 'Tasks' && <StudentTasks projectId={context.project.id} user={context.currentUser} previewId={previewId} query={query} />}
        {tab === 'Teams' && <WorkspaceTeams projectTitle={context.project.title} projectCode={context.project.code} onAssignmentChange={setAssignedTeam} />}
        {tab === 'Documentation' && <Documentation />}
      </StudentWorkspace>
    )
  }

  return (
    <AppShell>
      {loading && <p className="empty-state roomy" role="status">Loading project workspace...</p>}
      {!loading && error && <p className="inline-error" role="alert">{error}</p>}
      {!loading && context && (
        <SectionErrorBoundary section="Project workspace">
          <header className="project-header">
            <div className="project-heading-main">
              <span className="project-code">{context.project.code}</span>
              <div>
                <div className="title-and-status"><h1>{context.project.title}</h1></div>
                <p className="project-subtitle">{context.project.description}</p>
                <div className="project-metadata">
                  <span className="status-pill status-progress"><CircleDot size={13} />{context.project.status}</span>
                  <span><CalendarDays size={14} />Created {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${context.project.createdAt}T00:00:00`))}</span>
                  <span><Users size={14} />{assignedTeam?.name ?? 'Unassigned'}</span>
                  <span><UserRound size={14} />{context.currentUser.name} · {context.currentUser.role}</span>
                </div>
              </div>
            </div>
            <div className="project-header-actions">
              <button type="button" className="button button-secondary" onClick={() => setSharingProject(true)}>Share project</button>
              <button type="button" className="button button-primary" onClick={() => changeTab('Tasks')}>View tasks</button>
            </div>
          </header>

          <nav className="project-tabs" role="tablist" aria-label="Project sections">
            {tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} className={`project-tab${tab === item ? ' active' : ''}`} onClick={() => changeTab(item)}>{item}{item === 'Documentation' && <span className="tab-count">{documents.length}</span>}</button>)}
          </nav>

          <div className="project-tab-content">
            {tab === 'Overview' && <ProjectOverview context={context} assignedTeam={assignedTeam} tasks={tasks} documents={documents} onOpenTasks={() => changeTab('Tasks')} />}
            {tab === 'User stories' && <UserStories project={context.project} />}
            {tab === 'Tasks' && <Tasks project={context.project} />}
            {tab === 'Teams' && <WorkspaceTeams projectTitle={context.project.title} projectCode={context.project.code} onAssignmentChange={setAssignedTeam} />}
            {tab === 'Documentation' && <SectionErrorBoundary section="Documentation tab"><Documentation /></SectionErrorBoundary>}
          </div>
          {sharingProject && <ShareProjectModal context={context} onClose={() => setSharingProject(false)} />}
        </SectionErrorBoundary>
      )}
    </AppShell>
  )
}
