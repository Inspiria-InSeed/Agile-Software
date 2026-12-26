// Collects account details and starts the email-verification flow.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  User,
} from 'lucide-react'

import { apiRequest } from '../../api/client'
import { INSTITUTIONAL_EMAIL_DOMAIN } from '../../config/appConfig'
import './design.css'

export default function Register() {
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (isSubmitting) return

    const normalizedEmail = email.trim().toLowerCase()

    if (!name.trim()) {
      setError('Enter your full name.')
      return
    }

    if (!normalizedEmail.endsWith(`@${INSTITUTIONAL_EMAIL_DOMAIN}`)) {
      setError('Use your Inspiria institutional email.')
      return
    }

    if (password.length < 12 || password.length > 128) {
      setError('Password must be 12-128 characters.')
      return
    }

    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }

    setError('')
    setIsSubmitting(true)

    try {
      const result = await apiRequest<{
        message: string
        registrationId: string
        expiresIn: number
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: normalizedEmail,
          password: password,
          confirmPassword: confirm,
        }),
      })

      navigate('/verify-email', {
        state: {
          email: normalizedEmail,
          registrationId: result.registrationId,
          expiresIn: result.expiresIn,
        },
      })
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Registration failed.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="fx fx-register">
      <div className="fx-auth-card">

        <h1>Create your account</h1>

        <p className="fx-auth-subtitle">
          Get started with your institutional account.
        </p>

        <form
          className="fx-auth-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="fx-auth-field">
            <label htmlFor="name">Full Name</label>

            <div className="fx-auth-input">
              <User size={18} aria-hidden="true" />

              <input
                id="name"
                autoComplete="name"
                type="text"
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </div>

          <div className="fx-auth-field">
            <label htmlFor="email">Institutional Email</label>

            <div className="fx-auth-input">
              <Mail size={18} aria-hidden="true" />

              <input
                id="email"
                autoComplete="email"
                type="email"
                placeholder={`yourname@${INSTITUTIONAL_EMAIL_DOMAIN}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="fx-auth-hint">
              <Info size={14} aria-hidden="true" />
              Use your Inspiria institutional email
              (@{INSTITUTIONAL_EMAIL_DOMAIN})
            </div>
          </div>

          <div className="fx-auth-field">
            <label htmlFor="password">Password</label>

            <div className="fx-auth-input">
              <Lock size={18} aria-hidden="true" />

              <input
                id="password"
                autoComplete="new-password"
                type={show ? 'text' : 'password'}
                placeholder="Create a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? 'Hide password' : 'Show password'}
              >
                {show ? <Eye size={18} /> : <EyeOff size={18} />}
              </button>
            </div>

            <div className="fx-auth-hint">
              <Info size={14} aria-hidden="true" />
              Use 12–128 characters.
            </div>
          </div>

          <div className="fx-auth-field">
            <label htmlFor="confirm">Confirm Password</label>

            <div className="fx-auth-input">
              <Lock size={18} aria-hidden="true" />

              <input
                id="confirm"
                autoComplete="new-password"
                type={showConfirm ? 'text' : 'password'}
                placeholder="Confirm your password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />

              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                aria-label={
                  showConfirm ? 'Hide password' : 'Show password'
                }
              >
                {showConfirm
                  ? <Eye size={18} />
                  : <EyeOff size={18} />}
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
            {isSubmitting
              ? 'Sending...'
              : 'Send Verification Code'}

            <ArrowRight size={18} />
          </button>
        </form>

        <div className="fx-auth-divider">OR</div>

        <button
          className="fx-auth-button fx-auth-button-outline"
          type="button"
          title="Google integration is not connected yet"
          onClick={() => setError('Google sign-in is not connected yet. Register with your institutional email instead.')}
        >
          <img src={google} alt="" />
          Continue with Google
        </button>

        <p className="fx-auth-switch">
          Already have an account?{' '}
          <Link to="/sign-in">Sign In</Link>
        </p>

      </div>
    </main>
  )
}