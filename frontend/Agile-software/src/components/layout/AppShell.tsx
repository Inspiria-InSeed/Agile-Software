// Persistent navigation shell coordinates page links, global search, notifications, and account actions.
import { Bell, LayoutDashboard, Menu, Moon, Settings, Sun, Users, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { logout } from '../../api/auth'
import { getWorkspaceContext } from '../../api/workspaceApi'
import type { WorkspaceContext } from '../../types'

interface Props {
  children: ReactNode
}

export default function AppShell({ children }: Props) {
  const location = useLocation()
  const navigate = useNavigate()
  const searchRef = useRef<HTMLDivElement>(null)
  const notificationRef = useRef<HTMLDivElement>(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [searchValue, setSearchValue] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationsRead, setNotificationsRead] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('agile-software-theme') === 'dark')
  const [workspaceContext, setWorkspaceContext] = useState<WorkspaceContext | null>(null)
  const currentLabel = location.pathname.startsWith('/teams') ? 'Teams' : location.pathname.startsWith('/settings') ? 'Settings' : location.pathname === '/workspace' ? 'Workspace' : workspaceContext?.project.title ?? 'Workspace'
  const searchLinks = useMemo(() => [
    ...(workspaceContext ? [{ title: workspaceContext.project.title, description: 'Project workspace', to: '/workspace/project' }] : []),
    { title: 'Teams', description: 'Team directory', to: workspaceContext?.currentUser.role === 'Teacher' ? '/teams' : '/workspace/project?tab=teams' },
    { title: 'Documentation', description: 'Project files', to: '/workspace/project?tab=documentation' },
    { title: 'Settings', description: 'Accounts and preferences', to: '/settings' },
  ], [workspaceContext])
  const searchResults = useMemo(() => searchLinks.filter((item) =>
    `${item.title} ${item.description}`.toLowerCase().includes(searchValue.trim().toLowerCase())), [searchLinks, searchValue])
  const userName = workspaceContext?.currentUser.name ?? ''
  const userRole = workspaceContext?.currentUser.role ?? ''
  const userInitials = userName.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')

  // Persist the selected appearance on the document root so every routed feature follows it.
  useEffect(() => {
    const theme = darkMode ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    localStorage.setItem('agile-software-theme', theme)
  }, [darkMode])

  useEffect(() => {
    let active = true
    void getWorkspaceContext().then((result) => {
      if (active && result.data) setWorkspaceContext(result.data)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !searchRef.current?.contains(event.target)) setSearchOpen(false)
      if (event.target instanceof Node && !notificationRef.current?.contains(event.target)) setNotificationsOpen(false)
    }
    const openSearchShortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.querySelector<HTMLInputElement>('#app-shell-global-search')?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', openSearchShortcut)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('keydown', openSearchShortcut)
    }
  }, [])

  async function handleSignOut() {
    setLogoutError('')
    try {
      await logout()
      navigate('/sign-in', { replace: true })
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Sign out failed.')
    }
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') setSearchOpen(false)
    if (event.key === 'Enter' && searchResults[0]) {
      navigate(searchResults[0].to)
      setSearchValue('')
      setSearchOpen(false)
    }
  }

  function openSearchResult(path: string) {
    navigate(path)
    setSearchValue('')
    setSearchOpen(false)
    setMobileNavOpen(false)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar${mobileNavOpen ? ' mobile-nav-open' : ''}`}>
        <div className="brand-lockup"><span className="brand-mark">A</span><span>Agile<span className="brand-light">Flow</span></span></div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <NavLink to="/workspace" onClick={() => setMobileNavOpen(false)} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}><LayoutDashboard size={18} />Workspace</NavLink>
          {userRole === 'Teacher' && <NavLink to="/teams" onClick={() => setMobileNavOpen(false)} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}><Users size={18} />Teams</NavLink>}
          <NavLink to="/settings" onClick={() => setMobileNavOpen(false)} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}><Settings size={18} />Settings</NavLink>
        </nav>
        <div className="sidebar-profile"><span className="avatar avatar-sidebar">{userInitials}</span><span><strong>{userName}</strong><small>{userRole}</small></span></div>
      </aside>
      {mobileNavOpen && <button className="mobile-nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <div className="shell-main">
        <header className="topbar">
          <button type="button" className="icon-button mobile-nav-toggle" aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMobileNavOpen((open) => !open)}>{mobileNavOpen ? <X size={19} /> : <Menu size={19} />}</button>
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>{currentLabel}</strong></div>
          <div className="global-search-shell" ref={searchRef}>
            <label className="global-search" htmlFor="app-shell-global-search"><span aria-hidden="true">⌕</span><input id="app-shell-global-search" type="search" aria-label="Search workspace" aria-expanded={searchOpen} aria-controls="app-shell-search-results" placeholder="Search projects and teams" value={searchValue} onFocus={() => setSearchOpen(true)} onChange={(event) => setSearchValue(event.target.value)} onKeyDown={handleSearchKeyDown} /><kbd>⌘ K</kbd></label>
            {searchOpen && <div className="global-search-results" id="app-shell-search-results" role="listbox" aria-label="Workspace search results">
              {searchResults.map((item) => <button type="button" role="option" aria-selected="false" key={item.to} onClick={() => openSearchResult(item.to)}><strong>{item.title}</strong><small>{item.description}</small></button>)}
              {!searchResults.length && <p>No workspace matches.</p>}
            </div>}
          </div>
          {location.pathname === '/workspace' && <div className="notification-menu" ref={notificationRef}>
            <button type="button" className="icon-button notification-button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((open) => !open)}><Bell size={19} />{!notificationsRead && <i />}</button>
            {notificationsOpen && <div className="notification-popover" role="dialog" aria-label="Notifications">
              <div className="notification-heading"><strong>Notifications</strong><button type="button" onClick={() => setNotificationsRead(true)}>Mark all as read</button></div>
              {workspaceContext?.activity.slice(0, 2).map((activity) => <div className="notification-item" key={activity.id}><span className={`notification-dot notification-dot-${activity.tone}`} /><span><strong>{activity.title}</strong><small>{activity.description} · {activity.dateLabel}</small></span></div>)}
              {!workspaceContext?.activity.length && <p className="empty-state">No new notifications.</p>}
            </div>}
          </div>}
          <button
            type="button"
            className="icon-button theme-toggle"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={darkMode}
            onClick={() => setDarkMode((enabled) => !enabled)}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="account-menu">
            <button type="button" className="avatar avatar-top" aria-label="Open account menu" aria-expanded={accountMenuOpen} onClick={() => setAccountMenuOpen((open) => !open)}>{userInitials}</button>
            {accountMenuOpen && <div className="account-menu-popover" role="menu" aria-label="Account options">
              <span className="account-menu-name">{userName}</span>
              {logoutError && <span className="account-menu-error" role="alert">{logoutError}</span>}
              <button type="button" role="menuitem" onClick={() => void handleSignOut()}>Sign out</button>
            </div>}
          </div>
        </header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  )
}
