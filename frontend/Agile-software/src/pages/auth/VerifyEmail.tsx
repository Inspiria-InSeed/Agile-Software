import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Clock, MailCheck } from 'lucide-react'
import './auth.css'

const CODE_LENGTH = 6
const EXPIRY_SECONDS = 10 * 60

export default function VerifyEmail() {
  const location = useLocation()
  const email = (location.state as { email?: string } | null)?.email ?? 'yourname@inspiria.edu.in'

  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''))
  const [secondsLeft, setSecondsLeft] = useState(EXPIRY_SECONDS)
  const [error, setError] = useState('')
  const inputs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    if (secondsLeft <= 0) return
    const id = setInterval(() => setSecondsLeft((s) => s - 1), 1000)
    return () => clearInterval(id)
  }, [secondsLeft])

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')

  function handleChange(index: number, value: string) {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...digits]
    next[index] = digit
    setDigits(next)
    if (digit && index < CODE_LENGTH - 1) {
      inputs.current[index + 1]?.focus()
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus()
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const code = digits.join('')
    if (code.length < CODE_LENGTH) {
      setError('Enter the 6-digit code.')
      return
    }
    if (secondsLeft <= 0) {
      setError('The code has expired. Request a new one.')
      return
    }
    setError('')
    // TODO: send the code to the backend verification API
    console.log('Verify', { email, code })
  }

  function handleResend() {
    setDigits(Array(CODE_LENGTH).fill(''))
    setSecondsLeft(EXPIRY_SECONDS)
    setError('')
    inputs.current[0]?.focus()
    // TODO: call the backend to resend the code
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-illustration" aria-hidden="true">
          <MailCheck size={40} />
        </div>
        <h1>Verify your email</h1>
        <p className="auth-subtitle">
          Enter the 6-digit verification code sent to
          <br />
          <strong>{email}</strong>
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <div className="otp-row">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  inputs.current[i] = el
                }}
                className="otp-box"
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={d}
                aria-label={`Digit ${i + 1}`}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
              />
            ))}
          </div>

          <div className="auth-timer">
            <Clock size={16} aria-hidden="true" style={{ verticalAlign: 'middle' }} /> Code expires
            in{' '}
            <strong>
              {mm}:{ss}
            </strong>
          </div>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-button" type="submit">
            Verify Email <ArrowRight size={18} />
          </button>
        </form>

        <p className="auth-switch">
          Didn't receive the code?{' '}
          <button className="auth-link" type="button" onClick={handleResend}>
            Resend Code
          </button>
        </p>

        <hr style={{ border: 0, borderTop: '1px solid #d8e0ef', margin: '18px 0' }} />

        <Link className="auth-link" to="/register">
          <ArrowLeft size={16} style={{ verticalAlign: 'middle' }} /> Back to Registration
        </Link>
      </div>
    </div>
  )
}