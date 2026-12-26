import { useEffect, useState, useSyncExternalStore } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { getSession, refreshSession, subscribeSession } from '../../api/auth'
import { ApiError } from '../../api/client'
import { errorMessage } from '../common/useResource'

export default function RequireSession({ teacher = false }: { teacher?: boolean }) {
  const session = useSyncExternalStore(subscribeSession, getSession)
  const [checked, setChecked] = useState(() => Boolean(getSession()))
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (checked || getSession()) return
    let active = true
    void refreshSession().then(
      () => { if (active) setChecked(true) },
      (err: unknown) => {
        if (!active) return
        if (!(err instanceof ApiError) || err.status !== 401) setError(errorMessage(err))
        setChecked(true)
      },
    )
    return () => { active = false }
  }, [checked, attempt])
  if (!session && !checked) return <p role="status" style={{ padding: 24 }}>Checking your session…</p>
  if (!session && error) return <div style={{ padding: 24 }} role="alert">{error} <button onClick={() => { setError(''); setChecked(false); setAttempt((n) => n + 1) }}>Retry</button> <a href="/sign-in">Sign in</a></div>
  if (!session) return <Navigate to="/sign-in" replace />
  if (teacher && session.user.globalRole !== 'TEACHER') return <Navigate to="/workspace" replace />
  return <Outlet />
}
