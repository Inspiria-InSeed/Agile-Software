import { Navigate, Route, Routes } from 'react-router-dom'
import SignIn from './pages/auth/SignIn'
import Register from './pages/auth/Register'
import VerifyEmail from './pages/auth/VerifyEmail'
import Workspace from './pages/Workspace'
import TeacherWorkspace from './pages/teacher/TeacherWorkspace'
import ProjectOverview from './pages/teacher/ProjectOverview'
import RequireSession from './components/layout/RequireSession'
import TeamsPage from './pages/TeamsPage'
import SettingsPage from './pages/SettingsPage'

export default function App() {
  return <Routes>
    <Route path="/" element={<Navigate to="/workspace" replace />} />
    <Route path="/sign-in" element={<SignIn />} />
    <Route path="/register" element={<Register />} />
    <Route path="/verify-email" element={<VerifyEmail />} />
    <Route element={<RequireSession />}>
      <Route path="/workspace" element={<Workspace />} />
    </Route>
    <Route element={<RequireSession teacher />}>
      <Route path="/teacher" element={<TeacherWorkspace />} />
      <Route path="/teacher/project/:projectId" element={<ProjectOverview />} />
      <Route path="/teacher/project" element={<Navigate to="/teacher" replace />} />
      <Route path="/teacher/teams" element={<TeamsPage />} />
      <Route path="/teacher/settings" element={<SettingsPage />} />
      <Route path="/teams" element={<Navigate to="/teacher/teams" replace />} />
      <Route path="/settings" element={<Navigate to="/teacher/settings" replace />} />
    </Route>
    <Route path="*" element={<Navigate to="/workspace" replace />} />
  </Routes>
}
