// Project route loads workspace metadata and renders the selected feature in an isolated boundary.
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, Check, CircleDot, FileText, UserRound, Users } from 'lucide-react'
import { getDocuments } from '../api/docsApi'
import { getStories } from '../api/storiesApi'
import { isAvailableTask, getTaskBoard, SPRINT_STATUS_LABELS, TASK_STATUS_LABELS } from '../api/tasksApi'
import { getProjectTeamAssignment } from '../api/teamsApi'
import { getWorkspaceContext } from '../api/workspaceApi'
import AppShell from '../components/layout/AppShell'
import Modal from '../components/common/Modal'
import SectionErrorBoundary from '../components/common/SectionErrorBoundary'
import WorkUpdates from '../features/activity/WorkUpdates'
import Documentation from '../features/documentation/Documentation'
import Tasks from '../features/tasks/Tasks'
import StudentTasks from '../features/student-tasks/StudentTasks'
import StudentWorkspace from '../features/student-tasks/StudentWorkspace'
import UserStories from '../features/user-stories/UserStories'
import WorkspaceTeams from '../features/workspace-teams/WorkspaceTeams'
import type { Documentation as DocumentationRecord, Sprint, TaskItem, Team, UserStory, WorkspaceContext } from '../types'

type ProjectTab = 'Overview' | 'User stories' | 'Tasks' | 'Teams' | 'Documentation'

function tabFromQuery(value: string | null): ProjectTab {
  if (value === 'user-stories') return 'User stories'
  if (value === 'tasks') return 'Tasks'
  if (value === 'teams') return 'Teams'
  if (value === 'documentation') return 'Documentation'
  return 'Overview'
}

function TeamRoster({ team }: { team: Team | null }) {
  if (!team) return <p className="empty-state">No team assigned.</p>
  return (
    <section className="panel-card assigned-team-card">
      <h2>{team.name}</h2>
      <div className="table-scroll">
        <table className="data-table" aria-label="Team members">
          <thead><tr><th>Member</th><th>Role</th></tr></thead>
          <tbody>{team.members.map((member) => (
            <tr key={member.id}>
              <td data-label="Member">{member.name}</td>
              <td data-label="Role">{member.isLeader ? 'Team leader' : 'Member'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  )
}

function ProjectOverview({ context, assignedTeam, tasks, stories, sprints, onOpenTasks }: {
  context: WorkspaceContext
  assignedTeam: Team | null
  tasks: TaskItem[]
  stories: UserStory[]
  sprints: Sprint[]
  onOpenTasks: () => void
}) {
  const completeCount = tasks.filter((task) => task.status === TASK_STATUS_LABELS.complete).length
  const completionPercent = tasks.length ? Math.min(100, Math.round(completeCount / tasks.length * 100)) : 0
  const todoCount = tasks.filter((task) => task.status === TASK_STATUS_LABELS.todo).length
  const inProgressCount = tasks.filter((task) => task.status === TASK_STATUS_LABELS.inProgress).length
  const activeSprint = sprints.find((sprint) => sprint.status === SPRINT_STATUS_LABELS.active) ?? null
  const sprintTasks = activeSprint ? tasks.filter((task) => task.sprintId === activeSprint.id) : []
  const sprintComplete = sprintTasks.filter((task) => task.status === TASK_STATUS_LABELS.complete).length
  const sprintProgress = sprintTasks.length ? Math.round(sprintComplete / sprintTasks.length * 100) : 0
  return (
    <div className="project-overview">
      <SectionErrorBoundary section="Project summary">
        {/* Project totals and progress are derived from loaded story/task records; empty states remain valid when APIs return no records. */}
        <section className="project-overview-stats" aria-label="Project summary">
          {context.currentUser.role !== 'Student' && <div className="project-overview-stat"><span className="summary-stat-icon blue"><FileText size={18} /></span><span><strong>{stories.length}</strong><small>User stories</small></span></div>}
          <div className="project-overview-stat"><span className="summary-stat-icon amber"><Check size={18} /></span><span><strong>{tasks.length}</strong><small>Total tasks</small></span></div>
          <div className="project-overview-stat"><span className="summary-stat-icon lavender"><CircleDot size={18} /></span><span><strong>{completionPercent}%</strong><small>Complete</small></span></div>
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project activity">
        {/* Sprint card uses the selected active sprint and its tasks, keeping dates and progress synchronized with task updates. */}
        <section className="panel-card project-sprint-card">
          <div className="panel-heading"><div><h2>{activeSprint?.name ?? 'No active sprint'} {activeSprint && <span className="sprint-state-badge active">{activeSprint.status}</span>}</h2><p className="muted">{assignedTeam?.name ?? 'No team assigned'}</p></div>{activeSprint && <button type="button" className="button button-secondary" onClick={onOpenTasks}>Sprint details</button>}</div>
          {activeSprint ? <>
            <div className="project-sprint-dates"><CalendarDays size={15} />{new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${activeSprint.startsAt}T00:00:00`))} – {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${activeSprint.endsAt}T00:00:00`))}</div>
            <p className="project-sprint-goal">{activeSprint.goal || 'No sprint goal has been set.'}</p>
            <div className="project-progress"><div><span>{sprintComplete} of {sprintTasks.length} tasks complete</span><strong>{sprintProgress}%</strong></div><span className="progress-track"><i style={{ width: `${sprintProgress}%` }} /></span></div>
          </> : <p className="empty-state">No active sprint yet.</p>}
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project task progress">
        {/* The segmented bar visualizes status counts computed from the board, with a link to the full task experience. */}
        <section className="panel-card project-status-card">
          <div className="panel-heading"><div><h2>Project task progress</h2><p className="muted">Task status breakdown</p></div><button type="button" className="button button-secondary button-compact" onClick={onOpenTasks}>View tasks</button></div>
          <div className="task-status-segments" role="img" aria-label={`${todoCount} to do, ${inProgressCount} in progress, ${completeCount} complete`}>
            <span className="segment-todo" style={{ width: `${tasks.length ? todoCount / tasks.length * 100 : 0}%` }} />
            <span className="segment-progress" style={{ width: `${tasks.length ? inProgressCount / tasks.length * 100 : 0}%` }} />
            <span className="segment-complete" style={{ width: `${tasks.length ? completeCount / tasks.length * 100 : 0}%` }} />
          </div>
          <div className="task-status-legend"><span><i className="segment-todo" />To do <strong>{todoCount}</strong></span><span><i className="segment-progress" />In progress <strong>{inProgressCount}</strong></span><span><i className="segment-complete" />Done <strong>{completeCount}</strong></span></div>
          {!tasks.length && <p className="empty-state">No project tasks have been created.</p>}
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project activity">
        <WorkUpdates context={context} />
      </SectionErrorBoundary>
    </div>
  )
}

function ShareProjectModal({ context, onClose }: { context: WorkspaceContext; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const projectUrl = `${window.location.origin}/workspace/project`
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
  const [sprints, setSprints] = useState<Sprint[]>([])
  const [stories, setStories] = useState<UserStory[]>([])
  const [documents, setDocuments] = useState<DocumentationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sharingProject, setSharingProject] = useState(false)
  const requestedTab = tabFromQuery(searchParams.get('tab') ?? (searchParams.has('task') ? 'tasks' : null))
  const tabs: ProjectTab[] = ['Overview', 'User stories', 'Tasks', 'Teams', 'Documentation']

  const [query, setQuery] = useState('')

  const refreshTasks = useCallback(async (projectId: string) => {
    const result = await getTaskBoard(projectId)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to load project tasks.')
      return
    }
    setTasks(result.data.tasks)
    setSprints(result.data.sprints)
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
      const storyResult = workspaceResult.data.currentUser.role === 'Student'
        ? { data: [], error: null }
        : await getStories(workspaceResult.data.project.id)
      if (!active) return
      if (taskResult.data) setTasks(taskResult.data.tasks)
      if (taskResult.data) setSprints(taskResult.data.sprints)
      else setError(taskResult.error ?? 'Unable to load project tasks.')
      if (storyResult.data) setStories(storyResult.data)
      else setError((current) => current || 'Unable to load project stories.')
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

  const user = context?.currentUser
  const student = user?.role === 'Student'
  const tab = student && requestedTab === 'User stories' ? 'Overview' : requestedTab
  const previewId = import.meta.env.DEV ? searchParams.get('student') : null
  const changeTab = (nextTab: ProjectTab) => {
    setSearchParams(nextTab === 'Overview' ? {} : { tab: nextTab.toLowerCase().replace(' ', '-') })
  }
  if (isStudent && !loading && context) {
    const userName = assignedTeam?.members.find((member) => member.id === previewId)?.name ?? context.currentUser.name
    const keepPreview = (next: string) => setSearchParams(previewId ? { tab: next.toLowerCase(), student: previewId } : { tab: next.toLowerCase() })
    return (
      <StudentWorkspace project={context.project} teamName={assignedTeam?.name ?? 'Unassigned'} userName={userName} tab={tab} onTab={keepPreview} query={query} onQuery={setQuery}>
        {tab === 'Overview' && <ProjectOverview context={context} assignedTeam={assignedTeam} tasks={tasks} stories={stories} sprints={sprints} onOpenTasks={() => keepPreview('Tasks')} />}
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
            {tab === 'Overview' && <ProjectOverview context={context} assignedTeam={assignedTeam} tasks={tasks} stories={stories} sprints={sprints} onOpenTasks={() => changeTab('Tasks')} />}
            {tab === 'User stories' && <UserStories project={context.project} />}
            {tab === 'Tasks' && <Tasks project={context.project} teamName={assignedTeam?.name} />}
            {tab === 'Teams' && (user?.role === 'Teacher'
              ? <WorkspaceTeams projectTitle={context.project.title} projectCode={context.project.code} onAssignmentChange={setAssignedTeam} />
              : <TeamRoster team={assignedTeam} />)}
            {tab === 'Documentation' && <SectionErrorBoundary section="Documentation tab"><Documentation /></SectionErrorBoundary>}
          </div>
          {sharingProject && <ShareProjectModal context={context} onClose={() => setSharingProject(false)} />}
        </SectionErrorBoundary>
      )}
    </AppShell>
  )
}
