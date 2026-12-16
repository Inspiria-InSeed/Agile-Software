import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Laptop, Lock, Mail } from 'lucide-react'
import './auth.css'

export default function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.endsWith('@inspiria.edu.in')) {
      setError('Use your Inspiria institutional email (@inspiria.edu.in).')
      return
    }
    if (!password) {
      setError('Enter your password.')
      return
    }
    setError('')
    // TODO: connect to the backend sign-in API
    console.log('Sign in', { email, remember })
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-illustration" aria-hidden="true">
          <Laptop size={40} />
        </div>
        <h1>Welcome Back</h1>
        <p className="auth-subtitle">Sign in to access your workspace.</p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="email">Institutional Email</label>
            <div className="auth-input">
              <Mail size={18} aria-hidden="true" />
              <input
                id="email"
                type="email"
                placeholder="yourname@inspiria.edu.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="password">Password</label>
            <div className="auth-input">
              <Lock size={18} aria-hidden="true" />
              <input
                id="password"
                type={show ? 'text' : 'password'}
                placeholder="Enter your password"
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
          </div>

          <div className="auth-row">
            <label>
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />{' '}
              Remember me
            </label>
            <Link className="auth-link" to="/sign-in">
              Forgot password?
            </Link>
          </div>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-button" type="submit">
            Sign In <ArrowRight size={18} />
          </button>
        </form>

        <div className="auth-divider">OR</div>
        <button className="auth-button auth-button-outline" type="button">
          Continue with Google
        </button>

        <p className="auth-switch">
          Don't have an account? <Link to="/register">Create account</Link>
        </p>
      </div>
    </div>
  )
}