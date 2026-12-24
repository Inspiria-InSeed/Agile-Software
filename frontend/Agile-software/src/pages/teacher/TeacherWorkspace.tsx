import { useEffect, useState } from 'react'
import { Bell, Contact, Home, Layers, Plus, Search, Settings, User, Users } from 'lucide-react'
import './TeacherWorkspace.css'

// TODO (backend): replace this sample data with API calls
const projects = [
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

const stats = [
  { icon: Layers, value: projects.length, label: 'Projects', note: '' },
  { icon: Users, value: teams.length, label: 'Teams', note: '' },
  { icon: Contact, value: registeredStudents, label: 'Total members', note: 'Registered students' },
]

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

export default function TeacherWorkspace() {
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
            <button className="tw-create"><Plus /> Create project</button>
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
                        <a>{p.name}</a>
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
    </div>
  )
}