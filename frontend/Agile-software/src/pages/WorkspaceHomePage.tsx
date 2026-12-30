import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import { getSession } from '../api/auth'
import { api, date } from '../api/workspace'
import { errorMessage, useResource } from '../components/common/useResource'
import RequestState from '../components/common/RequestState'
import Modal from '../components/common/Modal'
import AppShell from '../components/layout/AppShell'
import './LiveWorkspace.css'
import StudentHome from '../features/student-tasks/StudentHome'

function CreateProject({ close }: { close: () => void }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const read = (key: string) => String(fields.get(key) ?? '').trim()
    setBusy(true)
    setError('')
    try {
      const project = await api.createProject({ title: read('title'), key: read('key'), description: read('description') })
      navigate('/workspace/project?project=' + project.id)
    } catch (reason) { setError(errorMessage(reason)) }
    finally { setBusy(false) }
  }
  return <Modal title="Create project" onClose={close} busy={busy} labelledBy="new-project">
    <form className="modal-body" onSubmit={(event) => void submit(event)}>
      <label>Project name<input className="text-input" name="title" required maxLength={200}/></label>
      <label>Project key<input className="text-input" name="key" required maxLength={100} placeholder="AS"/></label>
      <label>Description<textarea name="description" className="text-input" maxLength={5000}/></label>
      {error && <p role="alert" className="inline-error">{error}</p>}
      <footer className="modal-footer"><button type="button" className="button button-secondary" disabled={busy} onClick={close}>Cancel</button>
        <button className="button button-primary" disabled={busy}>Create project</button></footer>
    </form>
  </Modal>
}

export default function WorkspaceHomePage() {
  const user = getSession()?.user
  const teacher = user?.globalRole === 'TEACHER'
  const projects = useResource(api.projects)
  const [creating, setCreating] = useState(false)
  if (user && !teacher) return <StudentHome userId={user.id} userName={user.name}/>
  return <AppShell>
    <div className="workspace-dashboard">
      <header className="page-heading">
        <div><h1>{teacher ? 'Teacher workspace' : 'My workspace'}</h1><p className="page-description">Welcome back, {user?.name}</p></div>
        {teacher && <button className="button button-primary" onClick={() => setCreating(true)}><Plus size={16}/>Create project</button>}
      </header>
      <RequestState {...projects} retry={projects.reload}/>
      {projects.data && <section className="panel-card">
        <div className="panel-heading"><h2>{teacher ? 'Projects' : 'My projects'} · {projects.data.length}</h2>
          <button className="button button-secondary" onClick={projects.reload}>Refresh</button></div>
        {!projects.data.length && <p className="empty-state roomy">{teacher ? 'No projects yet.' : 'No projects assigned to your team yet.'}</p>}
        {projects.data.map((p) => <Link className="live-project" key={p.id} to={'/workspace/project?project=' + p.id}>
          <span className="project-code">{p.key}</span>
          <span><strong>{p.title}</strong><small>{p.owningTeam?.name ?? 'Unassigned'} · {date(p.createdAt)}{p.archivedAt ? ' · Archived' : ''}</small></span>
          <ArrowRight size={18}/>
        </Link>)}
      </section>}
      {creating && <CreateProject close={() => setCreating(false)}/>}
    </div>
  </AppShell>
}
