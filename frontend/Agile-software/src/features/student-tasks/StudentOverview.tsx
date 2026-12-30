import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, ChartNoAxesColumn, ChevronRight, Inbox, SquareCheck } from 'lucide-react'
import { api, date, initial, label, type Overview, type Task, type Team } from '../../api/workspace'
import { overviewModel } from './overviewModel'
import './StudentOverview.css'

interface Props {
  projectId: string
  userId: string
  onTab: (tab: 'Tasks' | 'Teams') => void
}

interface Data { tasks: Task[]; overview: Overview; team: Team | null }

async function load(projectId: string): Promise<Data> {
  const [project, tasks, overview] = await Promise.all([
    api.project(projectId), api.tasks(projectId), api.overview(projectId),
  ])
  const team = project.owningTeamId ? await api.team(project.owningTeamId) : null
  return { tasks, overview, team }
}

export default function StudentOverview({ projectId, userId, onTab }: Props) {
  const [state, setState] = useState<{ id: string; data?: Data; error?: string }>({ id: '' })
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    load(projectId).then(
      (data) => { if (active) setState({ id: projectId, data }) },
      (error: unknown) => {
        if (active) setState({ id: projectId, error: error instanceof Error ? error.message : 'Unable to load the overview.' })
      },
    )
    return () => { active = false }
  }, [projectId, retry])

  if (state.id === projectId && state.error) return (
    <div className="inline-error" role="alert">{state.error}{' '}
      <button type="button" className="button button-secondary" onClick={() => { setState({ id: '' }); setRetry(retry + 1) }}>Retry</button>
    </div>
  )
  if (state.id !== projectId || !state.data) return <p className="empty-state" role="status">Loading overview…</p>

  const { tasks, overview, team } = state.data
  const { mine, available, complete, sprint } = overviewModel(tasks, overview, userId, Boolean(overview.project.archivedAt))
  const leader = team?.members.find((m) => m.userId === team.leaderId)?.user
  const stats = [
    { name: 'My tasks', value: mine.length, icon: SquareCheck, tone: 'blue' },
    { name: 'Available tasks', value: available, icon: Inbox, tone: 'yellow' },
    { name: 'Project complete', value: `${complete}%`, icon: ChartNoAxesColumn, tone: 'green' },
  ]

  return (
    <div className="so">
      <section className="so-card so-stats">
        {stats.map(({ name, value, icon: Icon, tone }) => (
          <div key={name}>
            <span className={`so-icon so-${tone}`}><Icon /></span>
            <p><strong>{value}</strong>{name}</p>
          </div>
        ))}
      </section>

      <div className="so-grid">
        <div className="so-column">
          <section className="so-card so-sprint">
            {sprint ? (
              <>
                <h2>{sprint.name} <span className="so-badge so-green">{label(sprint.status)}</span></h2>
                <p className="so-muted so-dates"><Calendar />{date(sprint.plannedStartDate)} – {date(sprint.plannedEndDate)}</p>
                {sprint.goal && <p>{sprint.goal}</p>}
                <div className="so-row so-muted"><span>{sprint.progress.done} of {sprint.progress.total} tasks complete</span><b>{sprint.percent}%</b></div>
                <progress aria-label="Sprint progress" max={100} value={sprint.percent} />
              </>
            ) : <p className="so-muted">No current sprint.</p>}
          </section>

          <section className="so-card">
            <div className="so-row">
              <h2>{team?.name ?? 'Team'}</h2>
              <button type="button" className="so-link" onClick={() => onTab('Teams')}>View team<ChevronRight /></button>
            </div>
            {leader ? (
              <div className="so-person">
                <span className="so-icon so-blue">{initial(leader.name)}</span>
                <p><b>{leader.name}</b><span className="so-muted">Team leader</span></p>
              </div>
            ) : <p className="so-muted">No team leader yet.</p>}
          </section>
        </div>

        <section className="so-card">
          <div className="so-row">
            <h2>My tasks <span className="so-badge so-blue">{mine.length}</span></h2>
            <button type="button" className="so-link" onClick={() => onTab('Tasks')}>View tasks<ChevronRight /></button>
          </div>
          {mine.length ? (
            <ul>
              {mine.map((task) => (
                <li key={task.id}>
                  <Link to={`?${new URLSearchParams({ project: projectId, tab: 'tasks', task: task.id })}`}>
                    <span><b className="so-key">{task.key}</b><b>{task.title}</b><small className="so-muted">Due {date(task.dueDate)}</small></span>
                    <span className="so-badge so-blue">{task.status === 'TODO' ? 'To do' : label(task.status)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="so-muted">You have no open tasks.</p>}
          <div className="so-row so-foot">
            <span className="so-muted">{available} {available === 1 ? 'task' : 'tasks'} available to claim</span>
            <button type="button" className="so-link" onClick={() => onTab('Tasks')}>Browse<ChevronRight /></button>
          </div>
        </section>
      </div>
    </div>
  )
}
