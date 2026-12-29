// Maps public URLs to isolated page modules; each feature page owns its own error boundary.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { getSession, refreshSession, subscribeSession } from './api/auth'

import SignIn from './pages/auth/SignIn'
import Register from './pages/auth/Register'
import VerifyEmail from './pages/auth/VerifyEmail'
import WorkspacePage from './pages/WorkspacePage'
import WorkspaceHomePage from './pages/WorkspaceHomePage'
import TeamsPage from './pages/TeamsPage'
import SettingsPage from './pages/SettingsPage'

// Restore the real session before rendering a bookmarked task or a private route.
function WorkspaceSession() {
  const [restoring, setRestoring] = useState(() => !getSession())
  useEffect(() => {
    if (!restoring) return
    let active = true
    void refreshSession().catch(() => null).finally(() => {
      if (active) setRestoring(false)
    })
    return () => { active = false }
  }, [restoring])
  const session = useSyncExternalStore(subscribeSession, getSession)
  if (!session) {
    if (restoring) return <p className="empty-state" role="status">Restoring session…</p>
    return <Navigate to="/sign-in" replace />
  }
  return <Outlet key={session.user.id + session.user.globalRole} />
}

function TeamDirectory() {
  return getSession()?.user.globalRole === 'TEACHER'
    ? <TeamsPage />
    : <Navigate to="/workspace" replace />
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