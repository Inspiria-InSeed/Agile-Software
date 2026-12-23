import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'

import art from '../../assets/auth/signin-art.png'
import google from '../../assets/auth/google.png'
import { DEMO_CREDENTIALS, login } from '../../api/auth'
import './design.css'

export default function SignIn() {
  const navigate = useNavigate()
  const location = useLocation()

  // Keep the credentials, visibility toggle, and submit feedback local to sign-in.
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string>(location.state?.logoutError ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (isSubmitting) return

    // Normalize email before validation and before handing credentials to the API.
    const normalizedEmail = email.trim().toLowerCase()

    if (!normalizedEmail.includes('@')) {
      setError('Enter a valid email address.')
      return
    }

    if (!password) {
      setError('Enter your password.')
      return
    }

    setError('')
    setIsSubmitting(true)

    try {
      await login(normalizedEmail, password)

      navigate('/workspace', {
        replace: true,
      })
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Login failed.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleGoogle(credential: string) {
    if (isSubmitting) return
    setError(''); setIsSubmitting(true)
    try { await loginWithGoogle(credential); navigate('/workspace', { replace: true }) }
    catch (error) { setError(error instanceof Error ? error.message : 'Google sign-in failed.') }
    finally { setIsSubmitting(false) }
  }

  return (
    <main className="fx fx-signin">
      <div className="fx-auth-card">
        <aside className="fx-signin-visual">
          <div className="fx-signin-brand">
            <span className="fx-signin-brand-mark">AS</span>
            <span><strong>Agile Software</strong><small>PROJECT WORKSPACE</small></span>
          </div>
          <div className="fx-signin-art-wrap"><img className="fx-auth-art" src={art} alt="" /></div>
          <div className="fx-signin-promo">
            <span className="fx-signin-kicker">PLAN. BUILD. DELIVER.</span>
            <h2>Better work happens together.</h2>
            <p>Bring your team, tasks, and ideas together in one focused workspace.</p>
          </div>
          <div className="fx-signin-visual-footer"><span className="fx-signin-dot" />Your team workspace, ready when you are</div>
        </aside>

        <section className="fx-signin-panel" aria-labelledby="signin-heading">
          <div className="fx-signin-content">
            <span className="fx-signin-eyebrow">TEACHER ACCESS</span>
            <h1 id="signin-heading">Welcome back</h1>
            <p className="fx-auth-subtitle">Sign in to continue to your workspace.</p>

            {/* Credential fields validate locally, then delegate authentication to the API. */}
            <form className="fx-auth-form" onSubmit={handleSubmit} noValidate>
              <div className="fx-auth-field">
                <label htmlFor="signin-email">Email address</label>
                <div className="fx-auth-input">
                  <span className="fx-signin-input-icon" aria-hidden="true"><Mail size={18} /></span>
                  <input
                    id="signin-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="fx-auth-field">
                <div className="fx-signin-password-label">
                  <label htmlFor="signin-password">Password</label>
                </div>
                <div className="fx-auth-input">
                    <span className="fx-signin-input-icon" aria-hidden="true"><Lock size={18} /></span>
                  <input
                    id="signin-password"
                    name="password"
                    type={show ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((visible) => !visible)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                  >
                    {show ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                </div>
              </div>

              {error && <div className="fx-auth-error" role="alert">{error}</div>}

              <button className="fx-auth-button" type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in...' : 'Sign in'}
                <ArrowRight size={18} />
              </button>
            </form>

            <div className="fx-auth-divider">OR</div>

            {import.meta.env.DEV ? (
              <button
                className="fx-auth-button fx-auth-button-outline fx-demo-login"
                type="button"
                onClick={() => {
                  setEmail(DEMO_CREDENTIALS.email)
                  setPassword(DEMO_CREDENTIALS.password)
                  setError('')
                }}
              >
                <span>Fill development demo credentials<small>{DEMO_CREDENTIALS.email} · {DEMO_CREDENTIALS.password}</small></span>
              </button>
            ) : (
              <button
                className="fx-auth-button fx-auth-button-outline"
                type="button"
                title="Google integration is not connected yet"
                onClick={() => setError('Google sign-in is not connected yet. Use email and password instead.')}
              >
                <img src={google} alt="" />
                Continue with Google
              </button>
            )}

            <p className="fx-auth-switch">
              Don&apos;t have an account? <Link to="/register">Create account</Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}