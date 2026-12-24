import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bell, Calendar, ChartNoAxesColumnIncreasing, FileText, Home, Layers,
  Search, Settings, SquareCheck, User, Users,
} from 'lucide-react'
import './TeacherWorkspace.css'
import './ProjectOverview.css'

// TODO (backend): replace this sample data with API calls
const tasks = { todo: 4, doing: 3, done: 7 }
const sprint = { done: 6, total: 10 }
const userStories = 3

const updates = [
  { initials: 'AR', who: 'Ananya Roy', what: 'moved AS-07 to Done', when: 'Today, 10:15 AM' },
  { initials: 'PD', who: 'Priya Das', what: 'updated AS-09', when: 'Today, 9:40 AM' },
  { initials: 'SK', who: 'Soham Kundu', what: 'started AS-08', when: 'Yesterday' },
  { initials: 'T', who: 'Teacher', what: 'added a user story', when: 'Yesterday' },
]

const tabs = [
  { icon: FileText, label: 'Overview' },
  { icon: FileText, label: 'User stories' },
  { icon: SquareCheck, label: 'Tasks' },
  { icon: Users, label: 'Teams' },
  { icon: FileText, label: 'Documentation' },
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

export default function ProjectOverview() {
  const fit = useFit()
  const total = tasks.todo + tasks.doing + tasks.done
  const stats = [
    { icon: Layers, value: userStories, label: 'User stories' },
    { icon: SquareCheck, value: total, label: 'Tasks' },
    { icon: ChartNoAxesColumnIncreasing, value: `${Math.round((tasks.done / total) * 100)}%`, label: 'Complete' },
  ]
  const sprintPercent = Math.round((sprint.done / sprint.total) * 100)

  return (
    <div className="tw po" style={fit}>
      <aside className="tw-side">
        <Link className="active" to="/teacher"><Home /> Workspace</Link>
        <a><Users /> Teams</a>
        <a><Settings /> Settings</a>
        <div className="tw-me"><span><User /></span> Teacher</div>
      </aside>

      <div className="tw-main">
        <header className="tw-top">
          <span className="po-crumb"><Link to="/teacher">Workspace</Link> / <b>Agile Software</b></span>
          <label className="tw-search tw-global">
            <Search />
            <input placeholder="Search projects and teams" />
          </label>
          <Bell />
          <span className="tw-avatar">TK</span>
        </header>

        <main className="po-content">
          <section className="po-hero">
            <span className="po-badge">AS</span>
            <div>
              <h1>Agile Software</h1>
              <p>Agile project management workspace for student teams.</p>
              <div className="po-meta">
                <span className="po-pill">In progress</span>
                <span><Calendar /> Created 21 Dec 2026</span>
                <span><Users /> Team Alpha</span>
              </div>
            </div>
          </section>

          <nav className="po-tabs">
            {tabs.map(({ icon: Icon, label }) => (
              <span key={label} className={label === 'Overview' ? 'active' : ''}>
                <Icon /> {label}
              </span>
            ))}
          </nav>

          <section className="po-stats">
            {stats.map(({ icon: Icon, value, label }) => (
              <div key={label}>
                <i><Icon /></i>
                <span><strong>{value}</strong>{label}</span>
              </div>
            ))}
          </section>

          <div className="po-grid">
            <div>
              <section className="po-card po-sprint">
                <h2>Current sprint</h2>
                <div className="po-row">
                  <h3>Sprint 01</h3>
                  <span className="po-pill">In progress</span>
                  <span className="po-dates"><Calendar /> 21–25 Dec 2026</span>
                </div>
                <div className="po-goal"><span>Sprint goal</span> Deliver the first functional product demo.</div>
                <div className="po-bar"><b style={{ width: `${sprintPercent}%` }} /></div>
                <div className="po-under">
                  <span>{sprint.done} of {sprint.total} tasks complete</span>
                  <span>{sprintPercent}%</span>
                </div>
              </section>

              <section className="po-card po-progress">
                <h2>Task progress</h2>
                <div className="po-split">
                  <b className="todo" style={{ flex: tasks.todo }} />
                  <b className="doing" style={{ flex: tasks.doing }} />
                  <b className="done" style={{ flex: tasks.done }} />
                </div>
                <div className="po-legend">
                  <span><i className="todo" /> To do <strong>{tasks.todo}</strong></span>
                  <span><i className="doing" /> In progress <strong>{tasks.doing}</strong></span>
                  <span><i className="done" /> Done <strong>{tasks.done}</strong></span>
                </div>
              </section>
            </div>

            <section className="po-card po-updates">
              <h2>Recent work updates</h2>
              <ul>
                {updates.map((u) => (
                  <li key={u.initials}>
                    <span className="tw-avatar">{u.initials}</span>
                    <div>
                      <p><b>{u.who}</b> {u.what}</p>
                      <small>{u.when}</small>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </main>
      </div>
    </div>
  )
}