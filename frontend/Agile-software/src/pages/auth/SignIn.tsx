import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'

import art from '../../assets/auth/signin-art.png'
import { login, loginWithGoogle } from '../../api/client'
import GoogleSignIn from '../../components/common/GoogleSignIn'
import './design.css'

export default function SignIn() {
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string>(location.state?.logoutError ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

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

        <img className="fx-auth-art" width={324} height={184} src={art} alt="" />

        <h1>Welcome Back</h1>

        <p className="fx-auth-subtitle">
          Sign in to access your workspace.
        </p>

        <form
          className="fx-auth-form"
          onSubmit={handleSubmit}
          noValidate
        >

          <div className="fx-auth-field">
            <label htmlFor="email">Email</label>

            <div className="fx-auth-input">
              <Mail size={18} aria-hidden="true" />

              <input
                id="email"
                autoComplete="username"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="fx-auth-field">
            <label htmlFor="password">Password</label>

            <div className="fx-auth-input">
              <Lock size={18} aria-hidden="true" />

              <input
                id="password"
                autoComplete="current-password"
                type={show ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={
                  show ? 'Hide password' : 'Show password'
                }
              >
                {show ? <Eye size={18} /> : <EyeOff size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="fx-auth-error">{error}</div>
          )}

          <button
            className="fx-auth-button"
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Signing in...' : 'Sign In'}
            <ArrowRight size={18} />
          </button>

        </form>

        <GoogleSignIn disabled={isSubmitting} onCredential={(credential) => void handleGoogle(credential)}/>

        <p className="fx-auth-switch">
          Don't have an account?{' '}
          <Link to="/register">Create account</Link>
        </p>

      </div>
    </main>
  )
}