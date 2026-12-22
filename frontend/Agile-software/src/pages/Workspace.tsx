import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  getSession,
  refreshSession,
  logout,
} from '../api/auth'

import './auth/design.css'

export default function Workspace() {
  const navigate = useNavigate()

  const [session, setSession] = useState(getSession)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (getSession()) return

    let active = true

    refreshSession()
      .then((result) => {
        if (active) setSession(result)
      })
      .catch(() => {
        if (active) {
          navigate('/sign-in', { replace: true })
        }
      })

    return () => {
      active = false
    }
  }, [navigate])

  async function handleRefresh() {
    setError('')
    setBusy(true)

    try {
      const result = await refreshSession()
      setSession(result)
    } catch {
      navigate('/sign-in', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    setError('')
    setBusy(true)

    try {
      await logout()
      navigate('/sign-in', { replace: true })
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Logout failed.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (!session) {
    return <p>Checking your session...</p>
  }

  return (
  <div className="fx">
    <div
      style={{
        background: 'white',
        padding: '40px',
        borderRadius: '20px',
        display: 'grid',
        gap: '20px',
        width: 'min(90%, 480px)',
      }}
    >
      <h1>Welcome, {session.user.name}</h1>

      <p>{session.user.email}</p>

      <p>Role: {session.user.globalRole}</p>

      <p>Status: {session.user.status}</p>

      {error && (
        <p style={{ color: 'red' }}>{error}</p>
      )}

      <button
        className="fx-auth-button"
        style={{ padding: '15px' }}
        onClick={handleRefresh}
        disabled={busy}
      >
        Refresh Session
      </button>

      <button
        className="fx-auth-button"
        style={{ padding: '15px' }}
        onClick={handleLogout}
        disabled={busy}
      >
        Sign Out
      </button>
    </div>
  </div>
)
}