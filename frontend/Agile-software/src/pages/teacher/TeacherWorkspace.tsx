import { useCallback, useState, type FormEvent } from 'react'
import { Contact, Layers, Plus, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { api, date, initial, label, type Project } from '../../api/workspace'
import AppShell from '../../components/layout/AppShell'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import RequestState from '../../components/common/RequestState'
import { errorMessage, useResource } from '../../components/common/useResource'

function CreateProject({ onClose, onCreate }: { onClose: () => void; onCreate: (project: Project) => void }) {
  const [title, setTitle] = useState('')
  const [key, setKey] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { onCreate(await api.createProject({ title: title.trim(), key: key.trim().toUpperCase(), description: description.trim() })) }
    catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  return <Modal title="Create project" labelledBy="create-project" onClose={onClose} busy={busy}>
    <form className="modal-body" onSubmit={(e) => void submit(e)}>
      <div className="form-grid">
        <label>Project name *<input className="text-input" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Agile Software"/></label>
        <label>Project key *<input className="text-input" required maxLength={100} pattern="[^\s]+" value={key} onChange={(e) => setKey(e.target.value.toUpperCase())} placeholder="e.g. AS"/></label>
      </div>
      <label>Description<textarea className="text-input" rows={4} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the purpose of the project."/></label>
      <div className="muted">Project type: Scrum</div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer className="modal-footer"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy || !title.trim() || !key.trim()}>{busy ? 'Creating…' : 'Create project'}</button></footer>
    </form>
  </Modal>
}

export default function TeacherWorkspace() {
  const navigate = useNavigate()
  const load = useCallback(async () => {
    const [projects, teams, studentCount] = await Promise.all([api.projects(), api.teams(), api.studentCount()])
    return { projects, teams, studentCount }
  }, [])
  const resource = useResource(load)
  const [query, setQuery] = useState('')
  const [teamFilter, setTeamFilter] = useState('')
  const [creating, setCreating] = useState(false)
  const data = resource.data
  const filtered = data?.projects.filter((p) => `${p.title} ${p.key}`.toLowerCase().includes(query.toLowerCase()) && (!teamFilter || (teamFilter === 'unassigned' ? !p.owningTeamId : p.owningTeamId === teamFilter))) ?? []
  return <AppShell>
    <div className="page-heading"><div><h1>Teacher workspace</h1><p className="page-description">View and manage your projects.</p></div><button className="button button-primary" onClick={() => setCreating(true)}><Plus size={18}/> Create project</button></div>
    <RequestState {...resource} retry={resource.reload}/>
    {data && <>
      <section className="mvp-stats">
        {([{ icon: Layers, count: data.projects.length, text: 'Projects' }, { icon: Users, count: data.teams.length, text: 'Teams' }, { icon: Contact, count: data.studentCount, text: 'Registered students' }]).map(({ icon: Icon, count, text }) => <div key={text}><Icon size={27}/><span><strong>{count}</strong>{text}</span></div>)}
      </section>
      <div className="teacher-grid">
        <section className="panel-card">
          <h2>All projects</h2>
          <div className="table-toolbar"><SearchInput id="project-search" value={query} onChange={setQuery} placeholder="Search projects…"/><select aria-label="Filter by team" className="text-input" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}><option value="">All teams</option><option value="unassigned">Unassigned</option>{data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
          <div className="table-scroll">
            <table className="data-table projects-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Project name</th>
                  <th scope="col" role="columnheader">Created on</th>
                  <th scope="col" role="columnheader">Assigned team</th>
                </tr>
              </thead>
              <tbody role="rowgroup">{filtered.map((p) =>
                <tr role="row" key={p.id}>
                  <td role="cell"><Link className="project-row-link" to={`/teacher/project/${p.id}`}><span className="project-code">{p.key}</span>{p.title}</Link>{p.archivedAt && <small> Archived</small>}</td>
                  <td role="cell" data-label="Created on">{date(p.createdAt)}</td>
                  <td role="cell" data-label="Assigned team">{p.owningTeam?.name ?? 'Unassigned'}</td>
                </tr>)}
              </tbody>
            </table>
          {!filtered.length && <p className="empty-state">No projects found.</p>}</div>
        </section>
        <section className="panel-card"><div className="panel-heading"><h2>Teams</h2><Link className="document-link" to="/teacher/teams">View teams</Link></div>
          <p className="muted">{data.teams.filter((t) => t.availability === 'FREE').length} free · {data.teams.filter((t) => t.availability === 'OCCUPIED').length} occupied</p>
          {data.teams.map((t) => <div className="team-summary-row" key={t.id}><div className="mvp-avatars">{t.memberPreview?.map((m) => <span className="avatar avatar-small" key={m.id} title={m.name}>{initial(m.name)}</span>)}</div><div><Link to={`/teacher/teams?team=${t.id}`}><strong>{t.name}</strong></Link><small>{t.activeProject?.title ?? 'No project assigned'}</small></div><span className={`status-pill ${t.availability === 'FREE' ? 'status-active' : 'status-occupied'}`}>{label(t.availability)}</span></div>)}
          {!data.teams.length && <p className="empty-state">No teams created.</p>}
        </section>
      </div>
    </>}
    {creating && <CreateProject onClose={() => setCreating(false)} onCreate={(project) => { setCreating(false); navigate(`/teacher/project/${project.id}`) }}/>}
  </AppShell>
}
