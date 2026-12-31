import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, ChartNoAxesColumn, ChevronRight, Inbox, SquareCheck } from 'lucide-react'
import { api, initial, label, type Project, type Team } from '../../api/workspace'
import { useResource } from '../../components/common/useResource'
import RequestState from '../../components/common/RequestState'
import { calendarDate, sprintDates } from '../../utils/sprintDates'
import { overviewModel } from './overviewModel'
import './StudentOverview.css'

interface Props {
  project: Project
  team: Team | null
  userId: string
  onTab: (tab: 'Tasks' | 'Teams') => void
}

export default function StudentOverview({ project, team, userId, onTab }: Props) {
  const projectId = project.id
  const tasks = useResource(useCallback(() => api.tasks(projectId), [projectId]))
  const summary = useResource(useCallback(() => api.studentOverview(projectId), [projectId]))
  if (!tasks.data) return <RequestState {...tasks} retry={tasks.reload} />
  const { mine, available, complete, sprint } = overviewModel(
    tasks.data, summary.data ?? null, userId, Boolean(project.archivedAt || summary.data?.project.archivedAt),
  )
  const leader = team?.members.find((m) => m.userId === team.leaderId)?.user
  const stats = [
    { name: 'My tasks', value: mine.length, icon: SquareCheck, tone: 'blue' },
    { name: 'Available tasks', value: available, icon: Inbox, tone: 'yellow' },
    { name: 'Project complete', value: complete === null ? '—' : `${complete}%`, icon: ChartNoAxesColumn, tone: 'green' },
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
            {!summary.data ? <RequestState {...summary} retry={summary.reload} /> : sprint ? (
              <>
                <h2>{sprint.name} <span className="so-badge so-green">{label(sprint.status)}</span></h2>
                <p className="so-muted so-dates"><Calendar />{sprintDates(sprint.plannedStartDate?.slice(0, 10), sprint.plannedEndDate?.slice(0, 10))}</p>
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
                    <span><b className="so-key">{task.key}</b><b>{task.title}</b>{task.dueDate && <small className="so-muted">Due {calendarDate(task.dueDate.slice(0, 10))}</small>}</span>
                    <span className="so-badge so-blue">{task.status === 'TODO' ? 'To do' : label(task.status)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="so-muted">You have no open tasks.</p>}
          <div className="so-row so-foot">
            <span className="so-muted">{available} {available === 1 ? 'task' : 'tasks'} available to claim</span>
            {available > 0 && <button type="button" className="so-link" onClick={() => onTab('Tasks')}>Browse<ChevronRight /></button>}
          </div>
        </section>
      </div>
    </div>
  )
}
