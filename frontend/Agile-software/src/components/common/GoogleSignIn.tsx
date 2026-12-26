import { useEffect, useRef, useState } from 'react'

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void; auto_select: boolean }): void
  renderButton(parent: HTMLElement, options: { theme: string; size: string; text: string; width: number }): void
}
type GoogleWindow = Window & { google?: { accounts: { id: GoogleIdentity } } }
const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
let sdk: Promise<GoogleIdentity> | undefined

function loadGoogle() {
  const google = (window as GoogleWindow).google?.accounts.id
  if (google) return Promise.resolve(google)
  if (!sdk) {
    sdk = new Promise<GoogleIdentity>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.onload = () => {
        const identity = (window as GoogleWindow).google?.accounts.id
        if (identity) resolve(identity)
        else reject(new Error('Google sign-in unavailable'))
      }
      script.onerror = () => { script.remove(); reject(new Error('Google sign-in unavailable')) }
      document.head.appendChild(script)
    }).catch((error: unknown) => { sdk = undefined; throw error })
  }
  return sdk
}

// Google provides the credential, never a client secret. Backend verifies it.
export default function GoogleSignIn({ onCredential, disabled = false, linking = false }: {
  onCredential: (credential: string) => void; disabled?: boolean; linking?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const callback = useRef(onCredential)
  const blocked = useRef(disabled)
  const [error, setError] = useState('')
  useEffect(() => { callback.current = onCredential; blocked.current = disabled }, [onCredential, disabled])
  useEffect(() => {
    if (!clientId) return
    let active = true
    let observer: ResizeObserver | undefined
    void loadGoogle().then((identity) => {
      if (!active || !container.current) return
      identity.initialize({
        client_id: clientId,
        auto_select: false,
        callback: ({ credential }) => { if (active && !blocked.current && credential) callback.current(credential) },
      })
      const host = container.current
      let previousWidth = 0
      function render() {
        const width = Math.min(280, host.clientWidth)
        if (!active || width <= 0 || width === previousWidth) return
        previousWidth = width
        host.replaceChildren()
        identity.renderButton(host, {
          theme: 'outline', size: 'large', text: linking ? 'continue_with' : 'signin_with', width,
        })
      }
      observer = new ResizeObserver(render)
      observer.observe(host)
      render()
    }).catch(() => { if (active) setError('Google sign-in could not load. You can still use your password.') })
    return () => { active = false; observer?.disconnect() }
  }, [linking])
  if (!clientId) return null
  return <div className="google-auth-option">
    {linking && <p>Link your institutional Google account for future sign-ins.</p>}
    <div ref={container} aria-disabled={disabled} style={disabled ? { pointerEvents: 'none', opacity: 0.5 } : undefined}/>
    {error && <p role="alert">{error}</p>}
  </div>
}
