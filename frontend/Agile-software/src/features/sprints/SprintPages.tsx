import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, CalendarDays, ChartColumn, History, ListChecks } from 'lucide-react'
import { api, date, label, type Member, type Project, type SprintDetail, type SprintInfo, type SprintTask } from '../../api/workspace'
import RequestState from '../../components/common/RequestState'
import { useResource } from '../../components/common/useResource'
import { sprintDates } from '../../utils/sprintDates'
import { sprintList, sprintReport, sprintUrl, taskStates } from './sprintModel'
import './SprintPages.css'

interface Props { project: Project; members: Member[] }

function SprintTitle({ sprint }: { sprint: SprintInfo }) {
  const { name, status, goal, plannedStartDate, plannedEndDate, completedAt, startedAt } = sprint
  return <div className="sp-title">
    <div className="sp-line"><h3>{name}</h3><span className="sp-badge" data-state={status}>{label(status)}</span></div>
    <p className="sp-dates"><CalendarDays size={15}/>
      <span>Planned · {sprintDates(plannedStartDate?.slice(0, 10), plannedEndDate?.slice(0, 10))}</span>
      {startedAt && <span>Started {date(startedAt)}</span>}
      {completedAt && <span>Completed {date(completedAt)}</span>}
    </p>
    {goal && <p className="sp-goal">{goal}</p>}
  </div>
}

function Progress({ sprint }: { sprint: SprintInfo }) {
  const { total, done, percentComplete } = sprint.progress
  return <div className="sp-progress">
    <div className="sp-line"><span>{done} of {total} tasks done</span><strong>{percentComplete}%</strong></div>
    <div className="sp-track" aria-hidden="true"><span style={{ width: percentComplete + '%' }}/></div>
  </div>
}

function SprintIndex({ projectId, history }: { projectId: string; history: boolean }) {
  const resource = useResource(useCallback(() => api.sprints(projectId), [projectId]))
  const list = sprintList(resource.data ?? [], history)
  return <>
    <div className="sp-line">
      <h2>{history ? 'Sprint history' : 'Active and planned sprints'}</h2>
      <Link className="button button-secondary" to={sprintUrl(projectId, undefined, history ? undefined : 'history')}>
        {history ? <><ArrowLeft size={16}/>Current sprints</> : <><History size={16}/>Sprint history</>}
      </Link>
    </div>
    <RequestState {...resource} retry={resource.reload}/>
    {resource.data && !list.length && <p className="sp-card">
      {history ? 'No completed sprints yet.' : 'There are no active or planned sprints.'}
    </p>}
    {list.map((s) => <article className="sp-card sp-summary" key={s.id}>
      <SprintTitle sprint={s}/>
      <Progress sprint={s}/>
      <div className="sp-actions">
        <Link className="button button-secondary" to={sprintUrl(projectId, s.id, 'report')}><ChartColumn size={16}/>Report</Link>
        <Link className="button button-primary" to={sprintUrl(projectId, s.id)}>Open sprint<ArrowUpRight size={16}/></Link>
      </div>
    </article>)}
  </>
}

function Report({ sprint }: { sprint: SprintDetail }) {
  const { rows, scope, done, remaining, commitment, unestimated } = sprintReport(sprint)
  const closed = sprint.status === 'COMPLETED'
  return <section className="sp-card">
    <h3>Story points</h3>
    <dl className="sp-stats">
      <div><dt>{closed ? 'Final scope' : 'Current scope'}</dt><dd>{scope}</dd></div>
      {commitment != null && <div><dt>Committed at start</dt><dd>{commitment}</dd></div>}
      <div><dt>Completed</dt><dd>{done}</dd></div>
      <div><dt>Remaining</dt><dd>{remaining}</dd></div>
    </dl>
    {unestimated > 0 && <p className="sp-note">Tasks without point estimates ({unestimated}) count toward task progress only.</p>}
    <h3>Status breakdown</h3>
    <div className="sp-track sp-distribution" aria-hidden="true">
      {rows.map((r) => r.count > 0 && <span key={r.status} data-state={r.status} style={{ flex: r.count }}/>)}
    </div>
    <table className="sp-table sp-breakdown">
      <thead><tr><th>Status</th><th>Tasks</th><th>Story points</th></tr></thead>
      <tbody>{rows.map(({ status, count, points }) => <tr key={status}>
        <th scope="row"><i data-state={status}/>{taskStates[status]}</th><td>{count}</td><td>{points}</td>
      </tr>)}</tbody>
    </table>
  </section>
}

function SprintTasks({ project, members, sprint, issue }: Props & { sprint: SprintDetail; issue: string | null }) {
  const closed = sprint.status === 'COMPLETED'
  const names = new Map(members.map((m) => [m.userId, m.user.name]))
  const owner = (task: SprintTask) => task.assigneeId ? names.get(task.assigneeId) ?? 'Name unavailable' : 'Unassigned'
  const key = (task: SprintTask) => project.key + '-' + String(task.issueNumber).padStart(3, '0')
  // Never open a carried task's live record from a closed sprint.
  if (closed && issue) {
    const task = sprint.tasks.find((item) => item.id === issue)
    return <section className="sp-card">
      <Link className="sp-link" to={sprintUrl(project.id, sprint.id)}><ArrowLeft size={16}/>All sprint tasks</Link>
      {!task ? <p role="alert">This task is unavailable in this sprint.</p> : <>
        <h3 className="sp-task-title">{key(task)} · {task.title}</h3>
        <dl className="sp-stats">
          <div><dt>Status</dt><dd>{taskStates[task.status]}</dd></div>
          <div><dt>Assignee</dt><dd>{owner(task)}</dd></div>
          <div><dt>Priority</dt><dd>{label(task.priority)}</dd></div>
          <div><dt>Story points</dt><dd>{task.storyPoints ?? '—'}</dd></div>
          <div><dt>Added to sprint</dt><dd>{date(task.addedAt)}</dd></div>
          {task.committed != null && <div><dt>Committed at start</dt><dd>{task.committed ? 'Yes' : 'No'}</dd></div>}
        </dl>
        <p className="sp-note">Read only. Older records may use the current title, priority or assignee.</p>
      </>}
    </section>
  }
  return <section className="sp-card">
    <h3>{closed ? 'Sprint task history' : 'Sprint tasks'} ({sprint.tasks.length})</h3>
    {!sprint.tasks.length ? <p className="sp-note">No tasks in this sprint.</p> :
      <div className="sp-scroll" tabIndex={0} role="region" aria-label="Sprint task list">
        <table className="sp-table sp-tasks">
          <thead><tr><th>Task</th><th>Assignee</th><th>Status</th><th>Priority</th><th>Points</th></tr></thead>
          <tbody>{sprint.tasks.map((task) => <tr key={task.id}>
            <th scope="row">
              <Link to={closed ? sprintUrl(project.id, sprint.id, undefined, task.id)
                : '/workspace/project?' + new URLSearchParams({ project: project.id, tab: 'tasks', task: task.id })}>
                <b>{key(task)}</b> {task.title}
              </Link>
            </th>
            <td>{owner(task)}</td><td>{taskStates[task.status]}</td>
            <td>{label(task.priority)}</td><td>{task.storyPoints ?? '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>
}

function SprintView({ project, members, id, report, issue }: Props & { id: string; report: boolean; issue: string | null }) {
  const resource = useResource(useCallback(() => api.sprint(project.id, id), [project.id, id]))
  const sprint = resource.data
  const closed = sprint?.status === 'COMPLETED'
  return <>
    <div className="sp-line">
      <Link className="sp-link" to={sprintUrl(project.id, undefined, closed ? 'history' : undefined)}>
        <ArrowLeft size={16}/>{closed ? 'Sprint history' : 'Current sprints'}
      </Link>
      {sprint && <Link className="button button-secondary" to={sprintUrl(project.id, id, report ? undefined : 'report')}>
        {report ? <><ListChecks size={16}/>Sprint details</> : <><ChartColumn size={16}/>Sprint report</>}
      </Link>}
    </div>
    <RequestState {...resource} retry={resource.reload}/>
    {sprint && <>
      <h2>{report ? 'Sprint report' : closed && issue ? 'Historical task details' : 'Sprint details'}</h2>
      <section className="sp-card sp-summary"><SprintTitle sprint={sprint}/><Progress sprint={sprint}/></section>
      {closed && sprint.committedPoints == null &&
        <p className="sp-note" role="status">No completion snapshot exists. Available tasks and totals may differ from the original sprint.</p>}
      {report ? <Report sprint={sprint}/> : <SprintTasks project={project} members={members} sprint={sprint} issue={issue}/>}
    </>}
  </>
}

export default function SprintPages(props: Props) {
  const [params] = useSearchParams()
  const id = params.get('sprint')
  const view = params.get('view')
  return <div className="sp-pages">
    {id ? <SprintView {...props} id={id} report={view === 'report'} issue={params.get('issue')}/>
      : <SprintIndex projectId={props.project.id} history={view === 'history'}/>}
  </div>
}
