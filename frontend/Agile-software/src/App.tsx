// Maps public URLs to isolated page modules; each feature page owns its own error boundary.
import { Navigate, Route, Routes } from 'react-router-dom'

import SignIn from './pages/auth/SignIn'
import Register from './pages/auth/Register'
import VerifyEmail from './pages/auth/VerifyEmail'
import WorkspacePage from './pages/WorkspacePage'
import WorkspaceHomePage from './pages/WorkspaceHomePage'
import TeamsPage from './pages/TeamsPage'
import SettingsPage from './pages/SettingsPage'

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

      <Route path="/workspace" element={<WorkspaceHomePage />} />
      <Route path="/workspace/project" element={<WorkspacePage />} />
      <Route path="/teams" element={<TeamsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/teacher" element={<Navigate to="/workspace" replace />} />


    </Routes>
  )
}