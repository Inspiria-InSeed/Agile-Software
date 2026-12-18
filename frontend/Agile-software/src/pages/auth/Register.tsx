import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Info, Lock, Mail, User } from 'lucide-react'
import google from '../../assets/auth/google.png'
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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Enter your full name.')
      return
    }
    if (!email.endsWith('@inspiria.edu.in')) {
      setError('Use your Inspiria institutional email (@inspiria.edu.in).')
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
    // TODO: call the backend registration API to send the verification code
    navigate('/verify-email', { state: { email } })
  }

  return (
    <div className="fx fx-register">
      <div className="fx-auth-card">
        <h1>Create your account</h1>
        <p className="fx-auth-subtitle">Get started with your institutional account.</p>

        <form className="fx-auth-form" onSubmit={handleSubmit} noValidate>
          <div className="fx-auth-field">
            <label htmlFor="name">Full Name</label>
            <div className="fx-auth-input">
              <User size={18} aria-hidden="true" />
              <input
                id="name"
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
                type="email"
                placeholder="yourname@inspiria.edu.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="fx-auth-hint">
              <Info size={14} aria-hidden="true" />
              Use your Inspiria institutional email (@inspiria.edu.in)
            </div>
          </div>

          <div className="fx-auth-field">
            <label htmlFor="password">Password</label>
            <div className="fx-auth-input">
              <Lock size={18} aria-hidden="true" />
              <input
                id="password"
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
                type={showConfirm ? 'text' : 'password'}
                placeholder="Confirm your password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
              >
                {showConfirm ? <Eye size={18} /> : <EyeOff size={18} />}
              </button>
            </div>
          </div>

          {error && <div className="fx-auth-error">{error}</div>}

          <button className="fx-auth-button" type="submit">
            Send Verification Code <ArrowRight size={18} />
          </button>
        </form>

        <div className="fx-auth-divider">OR</div>
        <button className="fx-auth-button fx-auth-button-outline" type="button">
          <img src={google} alt="" /> Continue with Google
        </button>

        <p className="fx-auth-switch">
          Already have an account? <Link to="/sign-in">Sign In</Link>
        </p>
      </div>
    </div>
  )
}