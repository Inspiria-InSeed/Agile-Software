import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'

import art from '../../assets/auth/signin-art.png'
import google from '../../assets/auth/google.png'
import { login, loginDemo } from '../../api/auth'
import './design.css'

export default function SignIn() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string>(location.state?.logoutError ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function submitCredentials(
    action: () => Promise<unknown>,
  ) {
    setError('')
    setIsSubmitting(true)

    try {
      await action()
      navigate('/workspace', { replace: true })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Login failed.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return

    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail.includes('@')) {
      setError('Enter a valid email address.')
      return
    }
    if (!password) {
      setError('Enter your password.')
      return
    }

    await submitCredentials(() => login(normalizedEmail, password))
  }

  return (
    <main className="fx fx-signin">
      <div className="fx-auth-card">
        <img className="fx-auth-art" src={art} alt="" />
        <h1>Welcome Back</h1>
        <p className="fx-auth-subtitle">Sign in to access your workspace.</p>

        <form className="fx-auth-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="fx-auth-field">
            <label htmlFor="signin-email">Email</label>
            <div className="fx-auth-input">
              <Mail size={18} aria-hidden="true" />
              <input
                id="signin-email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="Enter your email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          </div>

          <div className="fx-auth-field">
            <label htmlFor="signin-password">Password</label>
            <div className="fx-auth-input">
              <Lock size={18} aria-hidden="true" />
              <input
                id="signin-password"
                name="password"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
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
            {isSubmitting ? 'Signing in...' : 'Sign In'}
            <ArrowRight size={18} />
          </button>
        </form>

        <div className="fx-auth-divider">OR</div>

        {import.meta.env.DEV ? (
          <button
            className="fx-auth-button fx-auth-button-outline"
            type="button"
            disabled={isSubmitting}
            onClick={() => void submitCredentials(loginDemo)}
          >
            Continue with demo account
          </button>
        ) : (
          <button
            className="fx-auth-button fx-auth-button-outline"
            type="button"
            disabled
            title="Google integration is not connected yet"
          >
            <img src={google} alt="" />
            Continue with Google
          </button>
        )}

        <p className="fx-auth-switch">
          Don&apos;t have an account? <Link to="/register">Create account</Link>
        </p>
      </div>
    </main>
  )
}
