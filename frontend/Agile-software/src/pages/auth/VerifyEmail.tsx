// Verifies the one-time email code and manages its countdown/resend lifecycle.
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react'

import art from '../../assets/auth/verify-art.png'
import { apiRequest } from '../../api/client'
import './design.css'

const CODE_LENGTH = 6

export default function VerifyEmail() {
  const location = useLocation()
  const navigate = useNavigate()

  const registration = location.state as {
    email?: string
    registrationId?: string
    expiresIn?: number
  } | null

  const email = registration?.email

  const [registrationId, setRegistrationId] = useState(
    registration?.registrationId ?? '',
  )

  const [digits, setDigits] = useState<string[]>(
    Array(CODE_LENGTH).fill(''),
  )

  const [secondsLeft, setSecondsLeft] = useState(
    registration?.expiresIn ?? 600,
  )

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)

  const inputs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    if (secondsLeft <= 0) return

    const id = setInterval(() => {
      setSecondsLeft((seconds) => Math.max(0, seconds - 1))
    }, 1000)

    return () => clearInterval(id)
  }, [secondsLeft])

  const mm = String(
    Math.floor(secondsLeft / 60),
  ).padStart(2, '0')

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

  function handleKeyDown(
    index: number,
    e: KeyboardEvent<HTMLInputElement>,
  ) {
    if (
      e.key === 'Backspace' &&
      !digits[index] &&
      index > 0
    ) {
      inputs.current[index - 1]?.focus()
    }
  }

  // Verify the OTP using the pending registration ID.
  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (isSubmitting || isResending) return

    const otp = digits.join('')

    if (otp.length !== CODE_LENGTH) {
      setError('Enter the 6-digit code.')
      return
    }

    if (secondsLeft <= 0) {
      setError('The code has expired. Request a new one.')
      return
    }

    setError('')
    setMessage('')
    setIsSubmitting(true)

    try {
      await apiRequest('/auth/register/verify', {
        method: 'POST',

        body: JSON.stringify({
          registrationId,
          otp,
        }),
      })

      navigate('/sign-in', {
        replace: true,
      })
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Verification failed.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  // Request a new OTP from the backend.
  async function handleResend() {
    if (isResending || isSubmitting) return

    setError('')
    setMessage('')
    setIsResending(true)

    try {
      const result = await apiRequest<{
        registrationId: string
        expiresIn: number
      }>('/auth/register/resend', {
        method: 'POST',

        body: JSON.stringify({
          registrationId,
        }),
      })

      setRegistrationId(result.registrationId)
      setSecondsLeft(result.expiresIn)
      setDigits(Array(CODE_LENGTH).fill(''))
      setMessage('A new verification code has been sent.')

      inputs.current[0]?.focus()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Unable to resend the code.',
      )
    } finally {
      setIsResending(false)
    }
  }

  // Prevent verification without a registration request.
  if (!registrationId || !email) {
    return <Navigate to="/register" replace />
  }

  return (
    <main className="fx fx-verify">
      <div className="fx-auth-card">

        <img
          className="fx-auth-art"
          width={295}
          height={206}
          src={art}
          alt=""
        />

        <h1>Verify your email</h1>

        <p className="fx-auth-subtitle">
          Enter the 6-digit verification code sent to
          <br />
          <strong>{email}</strong>
        </p>

        <form onSubmit={handleSubmit} noValidate>

          <div className="fx-otp-row">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputs.current[index] = element
                }}
                className="fx-otp-box"
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                autoFocus={index === 0}
                aria-label={`Digit ${index + 1}`}
                onChange={(e) =>
                  handleChange(index, e.target.value)
                }
                onKeyDown={(e) =>
                  handleKeyDown(index, e)
                }
              />
            ))}
          </div>

          <div className="fx-auth-timer">
            <Clock size={16} aria-hidden="true" />
            Code expires in{' '}
            <strong>{mm}:{ss}</strong>
          </div>

          {error && (
            <div role="alert" className="fx-auth-error">{error}</div>
          )}

          {message && (
            <p role="status">{message}</p>
          )}

          <button
            className="fx-auth-button"
            type="submit"
            disabled={
              isSubmitting ||
              isResending ||
              secondsLeft <= 0
            }
          >
            {isSubmitting
              ? 'Verifying...'
              : 'Verify Email'}

            <ArrowRight size={18} />
          </button>

        </form>

        <p className="fx-auth-switch">
          Didn't receive the code?{' '}

          <button
            className="fx-auth-link"
            type="button"
            onClick={handleResend}
            disabled={isResending || isSubmitting}
          >
            {isResending ? 'Sending...' : 'Resend Code'}
          </button>
        </p>

        <hr />

        <Link
          className="fx-auth-link fx-back"
          to="/register"
        >
          <ArrowLeft />
          Back to Registration
        </Link>

      </div>
    </main>
  )
}