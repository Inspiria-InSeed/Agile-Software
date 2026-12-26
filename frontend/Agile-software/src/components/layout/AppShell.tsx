import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Home, Users, Settings, LogOut, Menu, X } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'
import { getSession, logout } from '../../api/auth'
import { initial } from '../../api/workspace'
import '../../workspace.css'

export default function AppShell({ children, title = 'Workspace' }: { children: ReactNode; title?: string }) {
  const user = getSession()?.user
  const teacher = user?.globalRole === 'TEACHER'
  const navigate = useNavigate()
  const drawer = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 60rem)')
    const onResize = () => { if (!mobile.matches) drawer.current?.close() }
    mobile.addEventListener('change', onResize)
    return () => mobile.removeEventListener('change', onResize)
  }, [])

  async function signOut() {
    if (busy) return
    setBusy(true)
    try {
      await logout()
      navigate('/sign-in', { replace: true })
    } catch {
      navigate('/sign-in', {
        replace: true,
        state: { logoutError: 'Local session cleared. Server logout could not be confirmed.' },
      })
    } finally {
      setBusy(false)
    }
  }

  const links = [
    { path: teacher ? '/teacher' : '/workspace', label: 'Workspace', icon: Home },
    ...(teacher ? [
      { path: '/teacher/teams', label: 'Teams', icon: Users },
      { path: '/teacher/settings', label: 'Settings', icon: Settings },
    ] : []),
  ]
  const navigation = (
    <>
      <nav className="side-nav" aria-label="Main">
        {links.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            end
            to={path}
            onClick={() => drawer.current?.close()}
            className={({ isActive }) => {
              const projectOpen = path === '/teacher' && title.startsWith('Workspace /')
              return isActive || projectOpen ? 'side-link active' : 'side-link'
            }}
          >
            <Icon size={20} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-profile">
        <span className="avatar avatar-sidebar" aria-hidden="true">{initial(user?.name ?? 'User')}</span>
        <span><strong>{user?.name}</strong><small>{teacher ? 'Teacher' : 'Student'}</small></span>
      </div>
    </>
  )

  return (
    <div className="app-shell">
      <aside className="sidebar">{navigation}</aside>
      <dialog
        ref={drawer}
        id="workspace-navigation"
        className="mobile-drawer"
        aria-label="Workspace navigation"
        onClick={(event) => {
          if (event.clientX > event.currentTarget.getBoundingClientRect().right) drawer.current?.close()
        }}
      >
        <button className="icon-button" aria-label="Close navigation" onClick={() => drawer.current?.close()}>
          <X size={21} />
        </button>
        {navigation}
      </dialog>
      <div className="shell-main">
        <header className="topbar">
          <div className="topbar-inner">
            <button
              className="icon-button mobile-nav-toggle"
              aria-label="Open navigation"
              aria-haspopup="dialog"
              aria-controls="workspace-navigation"
              onClick={() => drawer.current?.showModal()}
            >
              <Menu size={21} />
            </button>
            <div className="breadcrumb" title={title}>{title}</div>
            <span className="avatar avatar-top" title={user?.name}>{initial(user?.name ?? 'User')}</span>
            <button className="button button-secondary" onClick={() => void signOut()} disabled={busy}>
              <LogOut size={16} aria-hidden="true" /> Sign out
            </button>
          </div>
        </header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  )
}
