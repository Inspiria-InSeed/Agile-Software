import TeacherWorkspace from './pages/teacher/TeacherWorkspace'
import { Navigate, Route, Routes } from 'react-router-dom'

import SignIn from './pages/auth/SignIn'
import Register from './pages/auth/Register'
import VerifyEmail from './pages/auth/VerifyEmail'
import Workspace from './pages/Workspace'
import ProjectOverview from './pages/teacher/ProjectOverview'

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

      <Route path="/workspace" element={<Workspace />} />
      <Route path="/teacher" element={<TeacherWorkspace />} />
      <Route path="/teacher/project" element={<ProjectOverview />} />


    </Routes>
  )
}