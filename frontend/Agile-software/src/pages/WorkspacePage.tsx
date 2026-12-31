// Project route loads workspace metadata and renders the selected feature in an isolated boundary.
import { useCallback, useState } from 'react'
import { Navigate, Link, useSearchParams } from 'react-router-dom'
import { CalendarDays, Check, CircleDot, FileText, UserRound, Users } from 'lucide-react'
import { useProjectDocuments } from '../features/documentation/useProjectDocuments'
import type { ProjectDocument } from '../api/docsApi'
import { sprintDates } from '../utils/sprintDates'
import { api, label } from '../api/workspace'
import { storyView } from '../api/storiesApi'
import { openProject, roster, type LiveProject } from '../api/workspaceApi'
import { useResource } from '../components/common/useResource'
import RequestState from '../components/common/RequestState'
import { timeline, type Update } from '../api/projectHistory'
import { loadBoard, SPRINT_STATUS_LABELS, TASK_STATUS_LABELS } from '../api/tasksApi'
import AppShell from '../components/layout/AppShell'
import Modal from '../components/common/Modal'
import SectionErrorBoundary from '../components/common/SectionErrorBoundary'
import WorkUpdates from '../features/activity/WorkUpdates'
import Documentation from '../features/documentation/Documentation'
import SprintPages from '../features/sprints/SprintPages'
import { sprintUrl } from '../features/sprints/sprintModel'
import Tasks from '../features/tasks/Tasks'
import StudentTasks from '../features/student-tasks/StudentTasks'
import StudentOverview from '../features/student-tasks/StudentOverview'
import StudentWorkspace from '../features/student-tasks/StudentWorkspace'
import TeamAllocation from '../features/student-tasks/TeamAllocation'
import TeamMembers from '../features/student-tasks/TeamMembers'
import UserStories from '../features/user-stories/UserStories'
import WorkspaceTeams from '../features/workspace-teams/WorkspaceTeams'
import type { Sprint, TaskItem, Team, UserStory, WorkspaceContext } from '../types'

type ProjectTab = 'Overview' | 'User stories' | 'Tasks' | 'Sprints' | 'Teams' | 'Documentation'

function tabFromQuery(value: string | null): ProjectTab {
  if (value === 'user-stories') return 'User stories'
  if (value === 'tasks') return 'Tasks'
  if (value === 'sprints') return 'Sprints'
  if (value === 'teams') return 'Teams'
  if (value === 'documentation') return 'Documentation'
  return 'Overview'
}

function ProjectOverview({ context, loadHistory, entries, assignedTeam, tasks, stories, sprints, onOpenTasks }: {
  context: WorkspaceContext
  loadHistory: () => Promise<Update[]>
  entries: Update[]
  assignedTeam: Team | null
  tasks: TaskItem[]
  stories: UserStory[]
  sprints: Sprint[]
  onOpenTasks: () => void
}) {
  const memberView = context.currentUser.role === 'Student'
  const completeCount = tasks.filter((task) => task.status === TASK_STATUS_LABELS.complete).length
  const completionPercent = tasks.length ? Math.min(100, Math.round(completeCount / tasks.length * 100)) : 0
  const todoCount = tasks.filter((task) => task.status === TASK_STATUS_LABELS.todo).length
  const inProgressCount = tasks.length - todoCount - completeCount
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
          <div className="project-overview-stat"><span className="summary-stat-icon amber"><Check size={18} /></span><span><strong>{tasks.length}</strong><small>{memberView ? 'Visible tasks' : 'Total tasks'}</small></span></div>
          <div className="project-overview-stat"><span className="summary-stat-icon lavender"><CircleDot size={18} /></span><span><strong>{completionPercent}%</strong><small>Complete</small></span></div>
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project activity">
        {/* Sprint card uses the selected active sprint and its tasks, keeping dates and progress synchronized with task updates. */}
        <section className="panel-card project-sprint-card">
          <div className="panel-heading"><div><h2>{activeSprint?.name ?? (memberView ? 'Sprint assignments' : 'No active sprint')} {activeSprint && <span className="sprint-state-badge active">{activeSprint.status}</span>}</h2><p className="muted">{assignedTeam?.name ?? 'No team assigned'}</p></div>{activeSprint && <Link className="button button-secondary" to={sprintUrl(context.project.id, activeSprint.id)}>Sprint details</Link>}</div>
          {activeSprint ? <>
            <div className="project-sprint-dates"><CalendarDays size={15} />{sprintDates(activeSprint.startsAt, activeSprint.endsAt)}</div>
            <p className="project-sprint-goal">{activeSprint.goal || 'No sprint goal has been set.'}</p>
            <div className="project-progress"><div><span>{sprintComplete} of {sprintTasks.length} tasks complete</span><strong>{sprintProgress}%</strong></div><span className="progress-track"><i style={{ width: `${sprintProgress}%` }} /></span></div>
          </> : <p className="empty-state">{context.currentUser.role === 'Student' ? 'Open Tasks to see your sprint assignments.' : 'No active sprint yet.'}</p>}
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project task progress">
        {/* The segmented bar visualizes status counts computed from the board, with a link to the full task experience. */}
        <section className="panel-card project-status-card">
          <div className="panel-heading"><div><h2>{memberView ? 'Visible task progress' : 'Project task progress'}</h2><p className="muted">Task status breakdown</p></div><button type="button" className="button button-secondary button-compact" onClick={onOpenTasks}>View tasks</button></div>
          <div className="task-status-segments" role="img" aria-label={`${todoCount} to do, ${inProgressCount} in progress, ${completeCount} complete`}>
            <span className="segment-todo" style={{ width: `${tasks.length ? todoCount / tasks.length * 100 : 0}%` }} />
            <span className="segment-progress" style={{ width: `${tasks.length ? inProgressCount / tasks.length * 100 : 0}%` }} />
            <span className="segment-complete" style={{ width: `${tasks.length ? completeCount / tasks.length * 100 : 0}%` }} />
          </div>
          <div className="task-status-legend"><span><i className="segment-todo" />To do <strong>{todoCount}</strong></span><span><i className="segment-progress" />In progress / review <strong>{inProgressCount}</strong></span><span><i className="segment-complete" />Done <strong>{completeCount}</strong></span></div>
          {!tasks.length && <p className="empty-state">No visible tasks yet.</p>}
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="Project activity">
        <WorkUpdates loadHistory={loadHistory} project={context.project.title} entries={entries} />
      </SectionErrorBoundary>
    </div>
  )
}

function ShareProjectModal({ context, onClose }: { context: WorkspaceContext; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const projectUrl = `${window.location.origin}/workspace/project?project=${context.project.id}`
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

function LiveOverview({ live, documents, onOpenTasks }: {
  live: LiveProject; documents: ProjectDocument[]; onOpenTasks: () => void
}) {
  const id = live.record.id
  const supervisor = live.context.currentUser.role !== 'Student'
  const load = useCallback(async () => {
    const [board, stories, overview] = await Promise.all([
      loadBoard(id, supervisor),
      supervisor ? api.stories(id) : Promise.resolve([]),
      supervisor ? api.overview(id) : Promise.resolve(null),
    ])
    return { board, stories: stories.map(storyView), overview }
  }, [id, supervisor])
  const overview = useResource(load)
  if (!overview.data) return <RequestState {...overview} retry={overview.reload}/>
  const { board, stories, overview: summary } = overview.data
  const entries = timeline(live, summary?.recentWorkUpdates ?? [], board.tasks, stories, board.sprints, documents)
  const loadHistory = async () => timeline(live, await api.workHistory(id), board.tasks, stories, board.sprints, documents)
  return <ProjectOverview loadHistory={loadHistory} context={live.context} entries={entries} assignedTeam={roster(live.team)}
    tasks={board.tasks} stories={stories} sprints={board.sprints} onOpenTasks={onOpenTasks}/>
}
function LeaderTeam({ live, onViewTasks }: { live: LiveProject; onViewTasks: () => void }) {
  const id = live.record.id
  const load = useCallback(() => loadBoard(id, true), [id])
  const board = useResource(load)
  const team = roster(live.team)
  if (!team) return <p className="empty-state">No team assigned.</p>
  if (!board.data) return <RequestState {...board} retry={board.reload}/>
  const tasks = board.data.tasks.map((task) => ({
    id: task.id,
    code: task.key,
    title: task.title,
    assigneeId: task.assigneeId,
    status: task.status === TASK_STATUS_LABELS.complete ? 'done' as const
      : task.status === TASK_STATUS_LABELS.todo ? 'todo' as const
      : 'in-progress' as const,
  }))
  return <TeamAllocation teamName={team.name} members={team.members} tasks={tasks} onViewTasks={onViewTasks}/>
}

export default function WorkspacePage() {
  const [params] = useSearchParams()
  const id = params.get('project')
  const load = useCallback(() => openProject(id ?? ''), [id])
  if (!id) return <Navigate to="/workspace" replace />
  return <ProjectRoute key={id} load={load}/>
}

function ProjectRoute({ load }: { load: () => Promise<LiveProject> }) {
  const result = useResource(load)
  if (!result.data) return <AppShell>
    <Link to="/workspace" className="document-link">Back to workspace</Link>
    <RequestState {...result} retry={result.reload}/>
  </AppShell>
  return <ProjectContent live={result.data} reload={result.reload}/>
}

function ProjectContent({ live, reload }: { live: LiveProject; reload: () => void }) {
  const { context, record } = live
  const user = context.currentUser
  const student = user.role === 'Student'
  const leader = user.role === 'Team Leader'
  const members = live.team?.members.filter(({ user }) => user.status === 'ACTIVE')
    .map(({ userId, user }) => ({ id: userId, name: user.name })) ?? []
  const [sharingProject, setSharingProject] = useState(false)
  const [query, setQuery] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = tabFromQuery(searchParams.get('tab') ?? (searchParams.has('task') ? 'tasks' : null))
  const tab = student && (requested === 'User stories' || requested === 'Sprints') ? 'Overview' : requested
  const library = useProjectDocuments(record, tab, !student)
  const tabs: ProjectTab[] = ['Overview', 'User stories', 'Tasks', 'Sprints', 'Teams', 'Documentation']
  const status = record.archivedAt ? label('ARCHIVED') : context.project.status
  function changeTab(next: ProjectTab) {
    setQuery('')
    const params = new URLSearchParams({ project: record.id })
    if (next !== 'Overview') params.set('tab', next.toLowerCase().replace(' ', '-'))
    setSearchParams(params)
  }
  const content = <SectionErrorBoundary key={tab} section={tab}>
    {tab === 'Overview' && <>
      {library.error && <p role="alert" className="inline-error">{library.error}</p>}
      {student
        ? <StudentOverview project={record} team={live.team} userId={user.id} onTab={changeTab}/>
        : <LiveOverview live={live} documents={library.documents} onOpenTasks={() => changeTab('Tasks')}/>}
    </>}
    {tab === 'Sprints' && !student && <SprintPages project={record} members={live.team?.members ?? []}/>}
    {tab === 'Tasks' && (student
      ? <StudentTasks projectId={record.id} projectTitle={record.title} user={user} query={query} archived={Boolean(record.archivedAt)}/>
      : <Tasks members={members} project={context.project} teamName={live.team?.name} leader={leader} canManage={leader && !record.archivedAt}/>)}
    {tab === 'User stories' && !student && <UserStories members={members} project={context.project} leader={leader} archived={Boolean(record.archivedAt)}/>}
    {tab === 'Teams' && (user.role === 'Teacher'
      ? <WorkspaceTeams project={record} onChange={reload}/>
      : leader
        ? <LeaderTeam live={live} onViewTasks={() => changeTab('Tasks')}/>
        : <TeamMembers team={roster(live.team)} me={user}/>)}
    {tab === 'Documentation' && <Documentation library={library}/>}
  </SectionErrorBoundary>
  if (student || leader) return (
    <StudentWorkspace leader={leader} project={context.project} teamName={live.team?.name ?? 'Unassigned'}
      userName={user.name} tab={tab} onTab={changeTab} query={query} onQuery={setQuery}>
      {content}
    </StudentWorkspace>
  )
  return (
    <AppShell workspaceContext={context}>
        <SectionErrorBoundary section="Project workspace">
          <header className="project-header">
            <div className="project-heading-main">
              <span className="project-code">{context.project.code}</span>
              <div>
                <div className="title-and-status"><h1>{context.project.title}</h1></div>
                <p className="project-subtitle">{context.project.description}</p>
                <div className="project-metadata">
                  <span className="status-pill status-progress"><CircleDot size={13} />{status}</span>
                  <span><CalendarDays size={14} />Created {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${context.project.createdAt}T00:00:00`))}</span>
                  <span><Users size={14} />{live.team?.name ?? 'Unassigned'}</span>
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
            {tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} className={`project-tab${tab === item ? ' active' : ''}`} onClick={() => changeTab(item)}>{item}{item === 'Documentation' && library.count !== undefined && <span className="tab-count">{library.count}</span>}</button>)}
          </nav>

          <div className="project-tab-content">{content}</div>
          {sharingProject && <ShareProjectModal context={context} onClose={() => setSharingProject(false)} />}
        </SectionErrorBoundary>
    </AppShell>
  )
}
