import { useCallback, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { CalendarDays, ChartNoAxesColumnIncreasing, FileText, LayoutDashboard, FolderOpen, Layers, Plus, SquareCheck, Users } from 'lucide-react'
import { api, date, initial, label, type Overview, type Project } from '../../api/workspace'
import { useResource } from '../../components/common/useResource'
import RequestState from '../../components/common/RequestState'
import SearchInput from '../../components/common/SearchInput'
import AppShell from '../../components/layout/AppShell'
import AddStoryModal from './AddStoryModal'
import StoryDetailsModal from './StoryDetailsModal'
import TasksTab from './TasksTab'
import TeamTab from './TeamTab'
import Documentation from '../../features/documentation/Documentation'

function Stories({ project, onStory, onChange }: { project: Project; onStory: (id: string) => void; onChange: () => void }) {
  const load = useCallback(() => api.stories(project.id), [project.id])
  const stories = useResource(load)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const shown = stories.data?.filter((story) => `${story.key} ${story.title} ${story.description ?? ''}`.toLowerCase().includes(query.toLowerCase())) ?? []
  return <div className="feature-page">
    <div className="page-heading"><h2>User stories</h2>{!project.archivedAt && <button className="button button-primary" onClick={() => setAdding(true)}><Plus size={18}/> Add story</button>}</div>
    <section className="panel-card"><SearchInput id="story-search" value={query} onChange={setQuery} placeholder="Search stories…"/><RequestState {...stories} retry={stories.reload}/>
      {stories.data && <div className="table-scroll">
        <table className="data-table stories-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Key</th>
              <th scope="col" role="columnheader">User story</th>
            </tr>
          </thead>
          <tbody role="rowgroup">{shown.map((story) =>
            <tr role="row" key={story.id}>
              <td role="cell"><button className="document-link" onClick={() => onStory(story.id)}>{story.key}</button></td>
              <td role="cell"><button className="story-title-link" onClick={() => onStory(story.id)}>{story.title}</button><p className="story-truncated">{story.description}</p></td>
            </tr>)}
          </tbody>
        </table>
      {!shown.length && <p className="empty-state">No user stories found.</p>}</div>}
    </section>
    {adding && <AddStoryModal projectId={project.id} subtitle={`${project.title} (${project.key})`} onClose={() => setAdding(false)} onAdd={() => { setAdding(false); stories.reload(); onChange() }}/>}
  </div>
}

function OverviewContent({ overview }: { overview: Overview }) {
  const { taskProgress: progress, currentSprint: sprint, recentWorkUpdates: updates } = overview
  const statuses = [{ name: 'To do', count: progress.todo, color: '#f5b700' }, { name: 'In progress', count: progress.inProgress, color: '#0755ef' }, { name: 'In review', count: progress.inReview, color: '#7c64ca' }, { name: 'Changes requested', count: progress.changesRequested, color: '#d47e2d' }, { name: 'Done', count: progress.done, color: '#35aa69' }]
  return <>
    <section className="mvp-stats">{[{ icon: Layers, value: overview.storyCount, name: 'User stories' }, { icon: SquareCheck, value: overview.taskCount, name: 'Tasks' }, { icon: ChartNoAxesColumnIncreasing, value: `${overview.percentComplete}%`, name: 'Complete' }].map(({ icon: Icon, value, name }) => <div key={name}><Icon size={28}/><span><strong>{value}</strong>{name}</span></div>)}</section>
    <div className="teacher-grid"><div className="overview-stack">
      <section className="panel-card"><h2>Current sprint</h2>{sprint ? <><div className="panel-heading"><h3>{sprint.name}</h3><span className="status-pill status-active">{label(sprint.status)}</span></div><p>{date(sprint.plannedStartDate)} – {date(sprint.plannedEndDate)}</p><p><b>Sprint goal:</b> {sprint.goal || 'Not specified'}</p><progress max={100} value={sprint.progress.percentComplete}/><p>{sprint.progress.done} of {sprint.progress.total} tasks complete · {sprint.progress.percentComplete}%</p></> : <p className="empty-state">No active sprint yet.</p>}</section>
      <section className="panel-card"><h2>Task progress</h2><div className="mvp-progress" aria-label={`${progress.percentComplete}% complete`}>{statuses.filter((s) => s.count > 0).map((s) => <span key={s.name} style={{ flex: s.count, backgroundColor: s.color }}/>)}</div><div className="progress-legend">{statuses.map((s) => <span key={s.name}><i style={{ backgroundColor: s.color }}/>{s.name} <strong>{s.count}</strong></span>)}</div>{!progress.total && <p className="muted">No tasks yet.</p>}</section>
    </div><section className="panel-card"><h2>Recent work updates</h2>{updates.map((update) => <div className="activity-item" key={update.id}><span className="avatar avatar-small">{initial(update.actorName ?? 'System')}</span><div><strong>{update.actorName ?? 'System'}</strong><p>{label(update.action)}{update.targetTitle ? ` · ${update.targetTitle}` : ''}</p><small>{new Date(update.createdAt).toLocaleString('en-IN')}</small></div></div>)}{!updates.length && <p className="empty-state">No recent work updates.</p>}</section></div>
  </>
}
const tabs = [{ id: 'overview', name: 'Overview', icon: LayoutDashboard }, { id: 'stories', name: 'User stories', icon: FileText }, { id: 'tasks', name: 'Tasks', icon: SquareCheck }, { id: 'teams', name: 'Teams', icon: Users }, { id: 'documentation', name: 'Documentation', icon: FolderOpen }]

function ProjectView({ id }: { id: string }) {
  const load = useCallback(() => api.overview(id), [id])
  const overview = useResource(load)
  const [params, setParams] = useSearchParams()
  const tab = tabs.find((item) => item.id === params.get('tab'))?.id ?? 'overview'
  const [storyId, setStoryId] = useState<string | null>(null)
  const project = overview.data?.project
  return <AppShell title={`Workspace${project ? ' / ' + project.title : ''}`}>
    <Link className="document-link" to="/teacher">← All projects</Link>
    <RequestState {...overview} retry={overview.reload}/>
    {project && overview.data && <>
      <header className="project-header mvp-project-header"><div className="project-heading-main"><span className="project-code">{project.key}</span><div><div className="title-and-status"><h1>{project.title}</h1></div><p className="project-subtitle">{project.description || 'No description'}</p><div className="project-metadata"><span className={`status-pill ${project.status === 'DONE' ? 'status-active' : project.status === 'IN_PROGRESS' ? 'status-progress' : ''}`}>{label(project.status)}</span><span><CalendarDays size={17}/> Created {date(project.createdAt)}</span><span><Users size={17}/> {project.owningTeam?.name ?? 'Unassigned'}</span></div></div></div></header>
      <nav className="project-tabs" aria-label="Project sections">{tabs.map(({ id: value, name, icon: Icon }) => <button type="button" key={value} className={`project-tab${tab === value ? ' active' : ''}`} aria-current={tab === value ? 'page' : undefined} onClick={() => setParams(value === 'overview' ? {} : { tab: value })}><Icon size={19}/>{name}</button>)}</nav>
      <div className="project-tab-content">
        {tab === 'overview' && <OverviewContent overview={overview.data}/>}
        {tab === 'stories' && <Stories project={project} onStory={setStoryId} onChange={overview.reload}/>}
        {tab === 'tasks' && <TasksTab projectId={id} onStory={setStoryId}/>}
        {tab === 'teams' && <TeamTab project={project} onChange={overview.reload}/>}
        {tab === 'documentation' && <Documentation project={project} onChange={overview.reload}/>}
      </div>
      {storyId && <StoryDetailsModal projectId={id} storyId={storyId} subtitle={project.title} onClose={() => setStoryId(null)}/>}
    </>}
  </AppShell>
}

export default function ProjectOverview() {
  const { projectId } = useParams()
  if (!projectId) return <Link to="/teacher">Return to workspace</Link>
  return <ProjectView key={projectId} id={projectId}/>
}
