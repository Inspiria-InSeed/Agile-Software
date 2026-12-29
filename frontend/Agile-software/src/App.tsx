// Maps public URLs to isolated page modules; each feature page owns its own error boundary.
import { useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { getSession, refreshSession } from './api/auth'

import SignIn from './pages/auth/SignIn'
import Register from './pages/auth/Register'
import VerifyEmail from './pages/auth/VerifyEmail'
import WorkspacePage from './pages/WorkspacePage'
import WorkspaceHomePage from './pages/WorkspaceHomePage'
import TeamsPage from './pages/TeamsPage'
import SettingsPage from './pages/SettingsPage'

// Restore the real session before rendering a bookmarked task or a private route.
function WorkspaceSession() {
  const { pathname, search } = useLocation()
  const preview = import.meta.env.DEV && pathname === '/workspace/project' && new URLSearchParams(search).get('student')
  const [restoring, setRestoring] = useState(() => !getSession())
  useEffect(() => {
    if (!restoring || preview) return
    let active = true
    void refreshSession().catch(() => null).finally(() => {
      if (active) setRestoring(false)
    })
    return () => { active = false }
  }, [restoring, preview])
  const session = getSession()
  if (!preview && !session) {
    if (restoring) return <p className="empty-state" role="status">Restoring session…</p>
    return <Navigate to="/sign-in" replace />
  }
  return <Outlet key={preview || 'session'} />
}

function TeamDirectory() {
  return getSession()?.user.globalRole === 'TEACHER'
    ? <TeamsPage />
    : <Navigate to="/workspace/project?tab=teams" replace />
}

export default function App() {
  return (
    <Routes>

      <Route
        path="/"
        element={<Navigate to="/sign-in" replace />}
      />

      <Route path="/sign-in" element={<SignIn />} />

      <Route path="/register" element={<Register />} />

      <Route
        path="/verify-email"
        element={<VerifyEmail />}
      />

      <Route element={<WorkspaceSession />}>
        <Route path="/workspace" element={<WorkspaceHomePage />} />
        <Route path="/workspace/project" element={<WorkspacePage />} />
        <Route path="/teams" element={<TeamDirectory />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="/teacher" element={<Navigate to="/workspace" replace />} />


    </Routes>
  )
}