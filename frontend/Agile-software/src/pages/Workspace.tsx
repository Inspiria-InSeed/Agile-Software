import { Navigate } from 'react-router-dom'
import { getSession } from '../api/auth'
import { api, date } from '../api/workspace'
import { useResource } from '../components/common/useResource'
import RequestState from '../components/common/RequestState'
import AppShell from '../components/layout/AppShell'
import GoogleLink from '../components/common/GoogleLink'

function StudentProjects() {
  const projects = useResource(api.projects)
  return <AppShell>
    <div className="page-heading"><h1>My workspace</h1></div>
    <RequestState {...projects} retry={projects.reload}/>
    {projects.data && <section className="panel-card"><h2>My projects</h2>
      {!projects.data.length && <p className="empty-state">Your teacher has not assigned your team to a project yet.</p>}
      {projects.data.map((project) => <article className="student-project" key={project.id}><h3>{project.title} ({project.key})</h3><p>{project.description || 'No description'}</p><p>Team: {project.owningTeam?.name ?? 'Unassigned'} · Created {date(project.createdAt)}</p></article>)}
    </section>}
    {import.meta.env.VITE_GOOGLE_CLIENT_ID && <section className="panel-card"><h2>Account</h2><GoogleLink/></section>}
  </AppShell>
}

// Sprint 1 provides a read-only scoped project view for students; task/sprint actions belong to Sprint 2.
export default function Workspace() {
  if (getSession()?.user.globalRole === 'TEACHER') return <Navigate to="/teacher" replace />
  return <StudentProjects />
}
