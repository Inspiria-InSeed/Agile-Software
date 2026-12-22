import { useState } from 'react'
import { Home, Users, Layers, Settings, User, Search, Bell, Plus, IdCard } from 'lucide-react'
import './TeacherWorkspace.css'

// TODO (backend): replace this sample data with API calls
const projects = [
  { code: 'AS', name: 'Agile Software', team: 'Team Alpha', status: 'In progress', progress: 50 },
  { code: 'IW', name: 'iNSEED Website', team: 'Team Beta', status: 'In progress', progress: 33 },
  { code: 'CA', name: 'Campus App', team: 'Team Gamma', status: 'Planning', progress: 25 },
]
const startTeams = [
  { name: 'Team Alpha', people: ['AR', 'PD', 'SK'], count: 5, leader: '' },
  { name: 'Team Beta', people: ['RM', 'NJ', 'AK'], count: 4, leader: '' },
  { name: 'Team Gamma', people: ['DS', 'KT', 'VB'], count: 5, leader: '' },
  { name: 'Team Delta', people: ['SP', 'MG', 'TR'], count: 3, leader: '' },
]
const students = startTeams.flatMap((t) => t.people)

export default function TeacherWorkspace() {
  const [teams, setTeams] = useState(startTeams)
  const [query, setQuery] = useState('')
  const [team, setTeam] = useState('')
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [members, setMembers] = useState<string[]>([])
  const [leader, setLeader] = useState('')

  const shown = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(query.toLowerCase()) &&
      (!team || p.team === team) &&
      (!status || p.status === status),
  )
  const totalMembers = teams.reduce((sum, t) => sum + t.count, 0)
  const taken = teams.some((t) => t.name.toLowerCase() === name.trim().toLowerCase())

  const toggle = (s: string) => {
    if (members.includes(s)) {
      setMembers(members.filter((m) => m !== s))
      if (leader === s) setLeader('')
    } else setMembers([...members, s])
  }

  const close = () => {
    setOpen(false)
    setName('')
    setMembers([])
    setLeader('')
  }

  const createTeam = () => {
    // TODO (backend): send name, members and leader to the API
    setTeams([...teams, { name: name.trim(), people: members.slice(0, 3), count: members.length, leader }])
    close()
  }

  return (
    <div className="tw">
      <aside className="tw-side">
        <h2>Teacher workspace</h2>
        <small>WORKSPACE</small>
        <a className="active"><Home size={20} />Workspace</a>
        <small>AGILE MANAGEMENT</small>
        <a><Users size={20} />Teams</a>
        <a><Layers size={20} />Projects</a>
        <div className="tw-bottom">
          <a><Settings size={20} />Settings</a>
          <a><span className="tw-av"><User size={20} /></span>Teacher</a>
        </div>
      </aside>

      <div className="tw-main">
        <header className="tw-top">
          <span>Workspace / <b>Overview</b></span>
          <label className="tw-search"><Search size={18} /><input placeholder="Search projects and teams" /></label>
          <Bell size={22} />
          <span className="tw-av">TK</span>
        </header>

        <main className="tw-body">
          <div className="tw-head">
            <div>
              <h1>Teacher workspace</h1>
              <p>Manage your teams, projects and user stories.</p>
            </div>
            <div className="tw-actions">
              <button className="tw-btn solid"><Plus size={18} />Create project</button>
              <button className="tw-btn" onClick={() => setOpen(true)}><Plus size={18} />Create team</button>
            </div>
          </div>

          <section className="tw-stats">
            <div><Layers size={38} /><p><b>{projects.length}</b>Projects</p></div>
            <div><Users size={42} /><p><b>{teams.length}</b>Teams</p></div>
            <div><IdCard size={42} /><p><b>{totalMembers}</b>Members</p></div>
          </section>

          <div className="tw-grid">
            <section className="tw-card">
              <div className="tw-title"><h3>Projects</h3><a>View all</a></div>
              <div className="tw-filters">
                <label className="tw-search"><Search size={18} />
                  <input placeholder="Search projects..." value={query} onChange={(e) => setQuery(e.target.value)} />
                </label>
                <select value={team} onChange={(e) => setTeam(e.target.value)}>
                  <option value="">All teams</option>
                  {teams.map((t) => <option key={t.name}>{t.name}</option>)}
                </select>
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">All statuses</option>
                  <option>In progress</option>
                  <option>Planning</option>
                </select>
              </div>
              <div className="tw-scroll">
                <table>
                  <thead><tr><th>Project</th><th>Team</th><th>Status</th><th>Progress</th><th /></tr></thead>
                  <tbody>
                    {shown.map((p) => (
                      <tr key={p.code}>
                        <td><span className={p.code === 'IW' ? 'tw-code yellow' : 'tw-code'}>{p.code}</span><u>{p.name}</u></td>
                        <td>{p.team}</td>
                        <td><span className={p.status === 'Planning' ? 'tw-pill plan' : 'tw-pill'}>{p.status}</span></td>
                        <td><span className="tw-bar"><i style={{ width: `${p.progress}%` }} /></span>{p.progress}%</td>
                        <td>•••</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {shown.length === 0 && <p>No projects match these filters.</p>}
              <a className="tw-more">View all projects →</a>
            </section>

            <section className="tw-card">
              <div className="tw-title"><h3>Teams</h3><button className="tw-btn small">Manage members</button></div>
              {teams.map((t) => (
                <div className="tw-team" key={t.name}>
                  <div className="tw-people">{t.people.map((x) => <span className="tw-av" key={x}>{x}</span>)}</div>
                  <div><b>{t.name}</b><span>{t.count} members{t.leader && ` · Leader: ${t.leader}`}</span></div>
                  <em>•••</em>
                </div>
              ))}
              <a className="tw-more">View all teams →</a>
            </section>
          </div>
        </main>
      </div>

      {open && (
        <div className="tw-overlay">
          <div className="tw-modal" role="dialog" aria-label="Create team">
            <h3>Create team</h3>
            <label>Team name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
            {taken && <span>A team with this name already exists.</span>}
            <p>Members</p>
            <div className="tw-checks">
              {students.map((s) => (
                <label key={s}><input type="checkbox" checked={members.includes(s)} onChange={() => toggle(s)} />{s}</label>
              ))}
            </div>
            <label>Team leader
              <select value={leader} onChange={(e) => setLeader(e.target.value)}>
                <option value="">Choose a selected member</option>
                {members.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <div className="tw-actions">
              <button className="tw-btn" onClick={close}>Cancel</button>
              <button className="tw-btn solid" disabled={!name.trim() || taken || !leader} onClick={createTeam}>Create team</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
