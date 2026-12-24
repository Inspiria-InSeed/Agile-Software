import { useEffect, useState, type FormEvent } from 'react'
import { Bell, Contact, Home, Layers, Plus, Search, Settings, User, Users, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import './TeacherWorkspace.css'

// TODO (backend): replace this sample data with API calls
const startProjects = [
  { code: 'AS', name: 'Agile Software', created: '21 Dec 2026', team: 'Team Alpha' },
  { code: 'IW', name: 'iNSEED Website', created: '18 Dec 2026', team: 'Team Beta' },
  { code: 'CA', name: 'Campus App', created: '15 Dec 2026', team: '' },
]

const teams = [
  { name: 'Team Alpha', people: ['AR', 'PD', 'SK'] },
  { name: 'Team Beta', people: ['RM', 'NJ', 'AK'] },
  { name: 'Team Gamma', people: ['DS', 'KT', 'VB'] },
  { name: 'Team Delta', people: ['SP', 'MG', 'TR'] },
]

const registeredStudents = 24

// The design is 1585 x 992, so scale the page to fit the window
function useFit() {
  const [size, setSize] = useState([window.innerWidth, window.innerHeight])
  useEffect(() => {
    const onResize = () => setSize([window.innerWidth, window.innerHeight])
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const [w, h] = size
  const zoom = Math.min(w / 1585, h / 992)
  return { zoom, height: h / zoom }
}

type NewProject = { name: string; code: string; description: string }

function CreateProject({ usedKeys, onClose, onCreate }: {
  usedKeys: string[]
  onClose: () => void
  onCreate: (project: NewProject) => void
}) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !code.trim()) return setError('Enter a project name and key.')
    if (usedKeys.includes(code.trim())) return setError('This project key is already used.')
    // TODO (backend): send the new project to the API
    onCreate({ name: name.trim(), code: code.trim(), description: description.trim() })
  }

  return (
    <div className="tw-overlay">
      <form className="tw-modal" role="dialog" aria-modal="true" aria-label="Create project" onSubmit={submit}>
        <button type="button" className="tw-close" aria-label="Close" onClick={onClose}><X /></button>
        <h2>Create project</h2>

        <div className="tw-fields">
          <label>
            <span>Project name <i>*</i></span>
            <input autoFocus required placeholder="e.g. Agile Software" value={name}
              onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span>Project key <i>*</i></span>
            <input required maxLength={6} placeholder="e.g. AS" value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <small>Unique project identifier.</small>
          </label>
        </div>

        <label>
          <span>Description</span>
          <textarea placeholder="Describe the purpose of the project." value={description}
            onChange={(e) => setDescription(e.target.value)} />
        </label>

        {error && <p className="tw-error">{error}</p>}

        <div className="tw-actions">
          <button type="button" className="tw-cancel" onClick={onClose}>Cancel</button>
          <button type="submit" className="tw-submit">Create project</button>
        </div>
      </form>
    </div>
  )
}

export default function TeacherWorkspace() {
  const [projects, setProjects] = useState(startProjects)
  const [creating, setCreating] = useState(false)

  const stats = [
    { icon: Layers, value: projects.length, label: 'Projects', note: '' },
    { icon: Users, value: teams.length, label: 'Teams', note: '' },
    { icon: Contact, value: registeredStudents, label: 'Total members', note: 'Registered students' },
  ]

  const addProject = ({ name, code }: NewProject) => {
    const created = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    setProjects([{ code, name, created, team: '' }, ...projects])
    setCreating(false)
  }

  const fit = useFit()
  const [query, setQuery] = useState('')
  const [teamFilter, setTeamFilter] = useState('')

  const shown = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(query.toLowerCase()) &&
      (teamFilter === '' || p.team === teamFilter),
  )
  const occupied = teams.filter((t) => projects.some((p) => p.team === t.name)).length

  return (
    <div className="tw" style={fit}>
      <aside className="tw-side">
        <a className="active"><Home /> Workspace</a>
        <a><Users /> Teams</a>
        <a><Settings /> Settings</a>
        <div className="tw-me"><span><User /></span> Teacher</div>
      </aside>

      <div className="tw-main">
        <header className="tw-top">
          <span>Workspace</span>
          <label className="tw-search tw-global">
            <Search />
            <input placeholder="Search projects and teams" />
          </label>
          <Bell />
          <span className="tw-avatar">TK</span>
        </header>

        <main className="tw-content">
          <div className="tw-heading">
            <div>
              <h1>Teacher workspace</h1>
              <p>View and manage all your projects.</p>
            </div>
            <button className="tw-create" onClick={() => setCreating(true)}><Plus /> Create project</button>
          </div>

          <section className="tw-stats">
            {stats.map(({ icon: Icon, value, label, note }) => (
              <div key={label}>
                <Icon className="tw-stat-icon" />
                <span>
                  <strong>{value}</strong>
                  {label}
                  {note && <small>{note}</small>}
                </span>
              </div>
            ))}
          </section>

          <div className="tw-grid">
            <section className="tw-card">
              <h2>All projects</h2>
              <div className="tw-filters">
                <label className="tw-search">
                  <Search />
                  <input
                    placeholder="Search projects..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
                  <option value="">All teams</option>
                  {teams.map((t) => <option key={t.name}>{t.name}</option>)}
                </select>
              </div>
              <table>
                <thead>
                  <tr><th>Project name</th><th>Created on</th><th>Assigned team</th></tr>
                </thead>
                <tbody>
                  {shown.map((p) => (
                    <tr key={p.code}>
                      <td>
                        <span className={p.code === 'IW' ? 'tw-code yellow' : 'tw-code'}>{p.code}</span>
                        {p.code === 'AS' ? <Link to="/teacher/project">{p.name}</Link> : <a>{p.name}</a>}
                      </td>
                      <td>{p.created}</td>
                      <td>{p.team || 'Unassigned'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="tw-card">
              <h2>Teams</h2>
              <p className="tw-count">{teams.length - occupied} free · {occupied} occupied</p>
              {teams.map((t) => {
                const project = projects.find((p) => p.team === t.name)
                return (
                  <div className="tw-team" key={t.name}>
                    {t.people.map((n) => <span className="tw-avatar" key={n}>{n}</span>)}
                    <div>
                      <b>{t.name}</b>
                      <span>{project ? project.name : 'No project assigned'}</span>
                    </div>
                    <em className={project ? 'busy' : 'free'}>{project ? 'Occupied' : 'Free'}</em>
                  </div>
                )
              })}
            </section>
          </div>
        </main>
      </div>

      {creating && (
        <CreateProject
          usedKeys={projects.map((p) => p.code)}
          onClose={() => setCreating(false)}
          onCreate={addProject}
        />
      )}
    </div>
  )
}