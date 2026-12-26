import { useState, type ReactNode } from 'react'
import { Home, Users, Settings, LogOut, Menu, X } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'
import { getSession, logout } from '../../api/auth'
import { initial } from '../../api/workspace'
import { errorMessage } from '../common/useResource'
import '../../workspace.css'

export default function AppShell({ children, title = 'Workspace' }: { children: ReactNode; title?: string }) {
  const user = getSession()?.user
  const teacher = user?.globalRole === 'TEACHER'
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function signOut() {
    if (busy) return
    setBusy(true)
    try {
      await logout()
      navigate('/sign-in', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      navigate('/sign-in', { replace: true, state: { logoutError: 'Local session cleared. Server logout could not be confirmed.' } })
    } finally { setBusy(false) }
  }
  return <div className="app-shell">
    <aside className={`sidebar${open ? ' mobile-nav-open' : ''}`}>
      <nav className="side-nav" aria-label="Workspace navigation">
        <NavLink end to={teacher ? '/teacher' : '/workspace'} onClick={() => setOpen(false)} className={({ isActive }) => `side-link${isActive || (teacher && title.startsWith('Workspace /')) ? ' active' : ''}`}><Home size={20}/> Workspace</NavLink>
        {teacher && <>
          <NavLink to="/teacher/teams" onClick={() => setOpen(false)} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}><Users size={20}/> Teams</NavLink>
          <NavLink to="/teacher/settings" onClick={() => setOpen(false)} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}><Settings size={20}/> Settings</NavLink>
        </>}
      </nav>
      <div className="sidebar-profile"><span className="avatar avatar-sidebar">{initial(user?.name ?? 'User')}</span><span><strong>{user?.name}</strong><small>{teacher ? 'Teacher' : 'Student'}</small></span></div>
    </aside>
    {open && <button className="mobile-nav-backdrop" onClick={() => setOpen(false)} aria-label="Close navigation"/>}
    <div className="shell-main">
      <header className="topbar">
        <button className="icon-button mobile-nav-toggle" onClick={() => setOpen(!open)} aria-label={open ? 'Close navigation' : 'Open navigation'}>{open ? <X/> : <Menu/>}</button>
        <div className="breadcrumb"><strong>{title}</strong></div>
        <span className="shell-spacer"/>
        <span className="avatar avatar-top" title={user?.name}>{initial(user?.name ?? 'User')}</span>
        <button className="button button-secondary" type="button" disabled={busy} onClick={() => void signOut()}><LogOut size={16}/> Sign out</button>
      </header>
      <main className="page-content">{error && <p role="alert">{error}</p>}{children}</main>
    </div>
  </div>
}
