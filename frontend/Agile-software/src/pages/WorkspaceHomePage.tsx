// Workspace dashboard composes project, team, and task API data into the leader overview.
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, Layers3, Users, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { isAvailableTask, getTaskBoard, SPRINT_STATUS_LABELS, TASK_STATUS_LABELS } from '../api/tasksApi'
import { getProjectTeamAssignment } from '../api/teamsApi'
import { getWorkspaceContext } from '../api/workspaceApi'
import SectionErrorBoundary from '../components/common/SectionErrorBoundary'
import AppShell from '../components/layout/AppShell'
import type { Sprint, TaskItem, Team, WorkspaceContext } from '../types'

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')
}

function dateRange(sprint: Sprint) {
  const format = (value: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(`${value}T00:00:00`))
  return `${format(sprint.startsAt)} – ${format(sprint.endsAt)}`
}

export default function WorkspaceHomePage() {
  const [context, setContext] = useState<WorkspaceContext | null>(null)
  const [team, setTeam] = useState<Team | null>(null)
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [sprints, setSprints] = useState<Sprint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void Promise.all([getWorkspaceContext(), getProjectTeamAssignment()]).then(async ([workspaceResult, teamResult]) => {
      if (!active) return
      if (workspaceResult.error || !workspaceResult.data) {
        setError(workspaceResult.error ?? 'Unable to load workspace data.')
        setLoading(false)
        return
      }
      if (teamResult.error || !teamResult.data) {
        setError(teamResult.error ?? 'Unable to load the assigned team.')
        setLoading(false)
        return
      }
      const boardResult = await getTaskBoard(workspaceResult.data.project.id)
      if (!active) return
      if (boardResult.error || !boardResult.data) {
        setError(boardResult.error ?? 'Unable to load project tasks.')
        setLoading(false)
        return
      }
      setContext(workspaceResult.data)
      setTeam(teamResult.data.assignedTeam)
      setTasks(boardResult.data.tasks)
      setSprints(boardResult.data.sprints)
      setError('')
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  const unassignedTasks = useMemo(() => tasks.filter((task) => context?.currentUser.role === 'Student' ? isAvailableTask(task) : !task.assigneeId), [context, tasks])
  const completedTasks = tasks.filter((task) => task.status === TASK_STATUS_LABELS.complete)
  const completionPercent = tasks.length ? Math.round(completedTasks.length / tasks.length * 100) : 0
  const activeSprint = sprints.find((sprint) => sprint.status === SPRINT_STATUS_LABELS.active)
    ?? sprints.find((sprint) => sprint.status === 'Planned')
    ?? null
  const sprintTasks = activeSprint ? tasks.filter((task) => task.sprintId === activeSprint.id) : []
  const sprintComplete = sprintTasks.filter((task) => task.status === TASK_STATUS_LABELS.complete).length
  const sprintPercent = sprintTasks.length ? Math.round(sprintComplete / sprintTasks.length * 100) : 0

  return (
    <AppShell>
      {loading && <p className="empty-state roomy" role="status">Loading workspace...</p>}
      {!loading && error && <p className="inline-error" role="alert">{error}</p>}
      {!loading && context && (
        <SectionErrorBoundary section="Workspace dashboard">
          <div className="workspace-dashboard">
            {/* The greeting anchors the dashboard in the signed-in user's workspace; the project and name come from API context. */}
            <header className="workspace-welcome">
              <h1>{context.currentUser.role === 'Team Leader' ? 'Team leader' : context.currentUser.role} workspace</h1>
              <p>Welcome back, {context.currentUser.name.split(' ')[0]}.</p>
            </header>

            {/* Summary figures are calculated from the loaded project, assigned team, and task board rather than duplicated UI constants. */}
            <section className="workspace-metrics" aria-label="Workspace summary">
              <article className="workspace-metric"><span className="metric-icon metric-blue"><Layers3 size={19} /></span><span><strong>{context.project.code}</strong><small>Current project</small></span></article>
              <article className="workspace-metric"><span className="metric-icon metric-purple"><Users size={19} /></span><span><strong>{team?.members.length ?? 0}</strong><small>Team members</small></span></article>
              <article className="workspace-metric"><span className="metric-icon metric-amber"><UserRound size={19} /></span><span><strong>{unassignedTasks.length}</strong><small>Unassigned tasks</small></span></article>
            </section>

            {/* The project card links into project tabs and computes completion from the board records returned by the task API. */}
            <section className="workspace-dashboard-grid">
              <article className="panel-card leader-project-card">
                <header className="dashboard-card-heading"><h2>My project</h2></header>
                <Link className="leader-project-link" to="/workspace/project">
                  <span className="project-code">{context.project.code}</span>
                  <span className="leader-project-name"><strong>{context.project.title}</strong><small>{team?.name ?? 'No team assigned'}</small></span>
                  <span className="status-pill status-progress">{context.project.status}</span>
                  <ArrowRight size={17} />
                </Link>
                <div className="leader-completion"><div><span>Project completion</span><strong>{completionPercent}%</strong></div><span className="progress-track" role="progressbar" aria-label="Project completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completionPercent}><i style={{ width: `${completionPercent}%` }} /></span></div>
              </article>

              {/* Unassigned work is actionable: selecting a task opens its details in the task board. */}
              <article className="panel-card leader-unassigned-card">
                <header className="dashboard-card-heading"><h2>Unassigned tasks</h2><span className="story-count-badge">{unassignedTasks.length}</span></header>
                {unassignedTasks.map((task) => <Link className="unassigned-task-link" key={task.id} to={`/workspace/project?tab=tasks&task=${encodeURIComponent(task.id)}`}><span><small>{task.key}</small><strong>{task.title}</strong></span><ArrowRight size={17} /></Link>)}
                {!unassignedTasks.length && <p className="empty-state">No unassigned tasks available.</p>}
              </article>

              {/* Sprint dates and completion are derived from the active/planned sprint and its current task assignments. */}
              <article className="panel-card leader-sprint-card">
                <header className="dashboard-card-heading"><h2>{activeSprint?.name ?? 'No sprint planned'}</h2>{activeSprint && <span className={`sprint-state-badge${activeSprint.status === SPRINT_STATUS_LABELS.active ? ' active' : ''}`}>{activeSprint.status}</span>}<Link to="/workspace/project?tab=tasks">Sprint details <ArrowRight size={15} /></Link></header>
                {activeSprint ? <>
                  <p className="leader-sprint-dates"><CalendarDays size={15} />{dateRange(activeSprint)}</p>
                  <p className="leader-sprint-goal">{activeSprint.goal || 'No sprint goal has been set.'}</p>
                  <div className="leader-completion"><div><span>{sprintComplete} of {sprintTasks.length} tasks complete</span><strong>{sprintPercent}%</strong></div><span className="progress-track" role="progressbar" aria-label="Sprint completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={sprintPercent}><i style={{ width: `${sprintPercent}%` }} /></span></div>
                </> : <p className="empty-state">No active sprint yet.</p>}
              </article>

              {/* Team members are rendered from the current assignment; the link opens team allocation and management. */}
              <article className="panel-card leader-team-card">
                <header className="dashboard-card-heading"><h2>{team?.name ?? 'Project team'}</h2><Link to="/workspace/project?tab=teams">Allocation <ArrowRight size={15} /></Link></header>
                {team ? <div className="leader-team-avatars" aria-label={`${team.members.length} team members`}>
                  {team.members.map((member) => <span key={member.id} className="avatar" title={member.name}>{initials(member.name)}</span>)}
                </div> : <p className="empty-state">No team is assigned to this project.</p>}
                <p className="leader-team-summary">{team?.members.length ?? 0} members · {tasks.filter((task) => !!task.assigneeId).length} assigned tasks</p>
              </article>
            </section>
          </div>
        </SectionErrorBoundary>
      )}
    </AppShell>
  )
}
