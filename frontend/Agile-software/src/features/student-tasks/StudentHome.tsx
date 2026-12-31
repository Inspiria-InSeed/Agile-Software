import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, ChevronRight, House, Inbox, Layers, Settings, SquareCheck } from 'lucide-react'
import { api, initial, label } from '../../api/workspace'
import { useResource } from '../../components/common/useResource'
import RequestState from '../../components/common/RequestState'
import { sprintDates } from '../../utils/sprintDates'
import { ProjectSearch } from './ProjectSearch'
import NoProjectAssigned from './NoProjectAssigned'
import { summarise } from './homeSummary'
import './StudentWorkspace.css'
import './StudentHome.css'

const projectUrl = (id: string) => '/workspace/project?project=' + encodeURIComponent(id)
const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function Bar({ value, name }: { value: number; name: string }) {
  return <progress className="sh-bar" max={100} value={value} aria-label={name} />
}

export default function StudentHome({ userId, userName }: { userId: string; userName: string }) {
  const load = useCallback(async () => {
    const projects = await api.projects()
    const activeTeam = projects.find((p) => !p.archivedAt && p.owningTeamId)?.owningTeamId
    const team = activeTeam ? api.team(activeTeam).catch(() => null) : null
    const data = await Promise.all(projects.map(async (project) => {
      const [tasks, overview] = await Promise.all([
        project.archivedAt ? [] : api.tasks(project.id),
        api.studentOverview(project.id).catch(() => null),
      ])
      return { project, tasks, overview }
    }))
    const roster = await team
    const leader = roster?.leaderId === userId && roster.members.some((member) => member.userId === userId)
    return { ...summarise(data, userId), leader, teamUnavailable: Boolean(activeTeam && !roster) }
  }, [userId])
  const result = useResource(load)
  const home = result.data
  const role = !home || home.teamUnavailable ? '' : home.leader ? 'Team leader' : 'Student'
  const tasksUrl = (id?: string) => id ? projectUrl(id) + '&tab=tasks' : '/workspace'

  return (
    <div className="sw sh">
      <aside className="sw-side">
        <nav>
          <Link className="active" to="/workspace"><House />Workspace</Link>
          <Link to="/settings"><Settings />Settings</Link>
        </nav>
        <div className="sw-user"><span className="sw-avatar">{initial(userName)}</span><span>{userName}<small>{role}</small></span></div>
      </aside>
      <div className="sw-main">
        <header className="sw-top">
          <span className="sw-crumb">Workspace</span>
          <ProjectSearch projects={home?.projects.map(({ project }) => project)} error={result.error} />
          <span className="sw-avatar">{initial(userName)}</span>
        </header>
        <main className="sw-body">
          <h1>{role ? role + ' workspace' : 'Workspace'}</h1>
          <p className="sh-muted">Welcome back, {userName.split(' ')[0]}.</p>
          <RequestState {...result} retry={result.reload} />
          {home && (home.teamUnavailable || home.projects.some((p) => p.percent === null)) &&
            <p className="inline-error" role="alert">Some workspace details are unavailable.{' '}
              <button type="button" className="button button-secondary" onClick={result.reload}>Retry</button>
            </p>}
          {home && !home.projects.length && <NoProjectAssigned />}
          {home && home.projects.length > 0 && <>
            <ul className="sh-card sh-stats">
              <li><Layers /><b>{home.projects.length}</b>{home.projects.length === 1 ? 'Project' : 'Projects'}</li>
              <li><SquareCheck /><b>{home.mine.length}</b>My tasks</li>
              <li><Inbox /><b>{home.available.length}</b>Available tasks</li>
            </ul>
            <div className="sh-grid">
              <div className="sh-column">
                <section className="sh-card">
                  <h2>My projects <small>{home.projects.length}</small></h2>
                  
                  {home.projects.map(({ project, status, percent }) => <div key={project.id}>
                    <Link className="sh-row" to={projectUrl(project.id)}>
                      <span className="sh-code">{project.key}</span>
                      <span className="sh-grow"><strong>{project.title}</strong><span className="sh-muted">{project.owningTeam?.name ?? 'Unassigned'}</span></span>
                      <span className="sh-pill">{status}</span><ChevronRight />
                    </Link>
                    <div className="sh-split sh-line"><span className="sh-muted">Project completion</span><b>{percent === null ? 'Unavailable' : percent + '%'}</b></div>
                    {percent !== null && <Bar value={percent} name={project.title + ' completion'} />}
                  </div>)}
                </section>
                {home.sprints.map((sprint) => <section className="sh-card sh-sprint" key={sprint.id}>
                  <h2>{sprint.name} <span className="sh-pill sh-green">Active</span></h2>
                  {home.projects.length > 1 && <p>{sprint.projectTitle}</p>}
                  <p className="sh-muted sh-date"><Calendar />{sprintDates(sprint.plannedStartDate?.slice(0, 10), sprint.plannedEndDate?.slice(0, 10))}</p>
                  {sprint.goal && <p>{sprint.goal}</p>}
                  <div className="sh-split"><span className="sh-muted">{sprint.done} of {sprint.total} tasks complete</span><b>{sprint.percent}%</b></div>
                  <Bar value={sprint.percent} name={sprint.name + ' progress'} />
                </section>)}
              </div>
              <section className="sh-card">
                <div className="sh-split">
                  <h2>My tasks <small>{home.mine.length}</small></h2>
                  {home.projects.length > 0 && <Link className="sh-link" to={tasksUrl(home.mine[0]?.projectId ?? home.projects[0].project.id)}>View tasks<ChevronRight /></Link>}
                </div>
                {!home.mine.length && <p className="sh-muted">You have no open tasks.</p>}
                {home.mine.map((task) => <Link className="sh-row sh-task" key={task.id} to={tasksUrl(task.projectId) + '&task=' + encodeURIComponent(task.id)}>
                  <span className="sh-grow"><b className="sh-key">{task.key}</b><strong>{task.title}</strong>{task.dueDate && <span className="sh-muted">Due {shortDate(task.dueDate)}</span>}</span>
                  <span className="sh-pill">{task.status === 'TODO' ? 'To do' : label(task.status)}</span>
                </Link>)}
                <div className="sh-split sh-line">
                  <span className="sh-muted">{home.available.length} {home.available.length === 1 ? 'task' : 'tasks'} available to claim</span>
                  {home.available[0] && <Link className="sh-link" to={tasksUrl(home.available[0].projectId)}>Browse<ChevronRight /></Link>}
                </div>
              </section>
            </div>
          </>}
        </main>
      </div>
    </div>
  )
}
