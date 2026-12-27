import { useState } from 'react'
import { authorizedRequest } from '../../api/client'
import GoogleSignIn from './GoogleSignIn'
import { errorMessage } from './useResource'

export default function GoogleLink() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function link(idToken: string) {
    if (busy) return
    setBusy(true); setMessage('')
    try {
      await authorizedRequest('/auth/google/link', { method: 'POST', body: JSON.stringify({ idToken }) })
      setMessage('Google account linked. You can now sign in with Google.')
    } catch (error) { setMessage(errorMessage(error)) }
    finally { setBusy(false) }
  }
  return <><GoogleSignIn linking disabled={busy} onCredential={(token) => void link(token)}/>{message && <p role="status">{message}</p>}</>
}
