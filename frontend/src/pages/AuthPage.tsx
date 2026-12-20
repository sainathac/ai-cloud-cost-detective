import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, getToken, setToken } from '../api'
import AuthLayout from '../components/AuthLayout'

type Mode = 'sign-in' | 'sign-up' | 'otp' | 'forgot'
type Step = 'request' | 'verify'

const inputCls =
  'w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500'

const codeCls =
  'w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-center font-mono text-lg tracking-[0.4em] text-zinc-100 placeholder-zinc-600 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500'

const linkCls =
  'text-zinc-500 underline-offset-2 hover:underline text-sm'

export default function AuthPage({ initialMode }: { initialMode: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [step, setStep] = useState<Step>('request')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [code, setCode] = useState('')
  const [needsVerification, setNeedsVerification] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  if (getToken()) return <Navigate to="/" replace />

  function resetFields() {
    setPassword('')
    setNewPassword('')
    setCode('')
    setError(null)
    setInfo(null)
    setNeedsVerification(false)
    setStep('request')
  }

  function switchMode(next: Mode) {
    if (busy) return
    setMode(next)
    resetFields()
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      // Email verification after sign-up
      if (needsVerification) {
        const res = await api<{ access_token: string }>('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({ email, code, purpose: 'verify_email' }),
        })
        setToken(res.access_token)
        navigate('/')
        return
      }

      // Passwordless login (email OTP)
      if (mode === 'otp') {
        if (step === 'request') {
          await api('/api/auth/otp/request', {
            method: 'POST',
            body: JSON.stringify({ email, purpose: 'signin' }),
          })
          setInfo('Code sent — check your email.')
          setStep('verify')
          return
        }
        const res = await api<{ access_token: string }>('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({ email, code, purpose: 'signin' }),
        })
        setToken(res.access_token)
        navigate('/')
        return
      }

      // Forgot password (code method)
      if (mode === 'forgot') {
        if (step === 'request') {
          await api('/api/auth/otp/request', {
            method: 'POST',
            body: JSON.stringify({ email, purpose: 'reset' }),
          })
          setInfo('Reset code sent — check your email.')
          setStep('verify')
          return
        }
        const res = await api<{ access_token: string }>('/api/auth/password/reset', {
          method: 'POST',
          body: JSON.stringify({ email, code, new_password: newPassword }),
        })
        setToken(res.access_token)
        navigate('/')
        return
      }

      // Regular sign in / sign up
      if (mode === 'sign-in') {
        const res = await api<{ access_token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        })
        setToken(res.access_token)
        navigate('/')
        return
      }

      const res = await api<{ require_verification: boolean }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      if (res.require_verification) {
        setNeedsVerification(true)
        setInfo('Verification code sent — check your email.')
        return
      }
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  const subtitle = needsVerification
    ? 'Enter the6-digit code from your email'
    : mode === 'sign-in'
      ? 'Sign in to continue'
      : mode === 'sign-up'
        ? 'Create an account to continue'
        : mode === 'forgot'
          ? step === 'request'
            ? 'Enter your email to receive a reset code'
            : 'Enter the code and choose a new password'
          : step === 'request'
            ? 'Enter your email to receive a sign-in code'
            : 'Enter the6-digit code from your email'

  const submitLabel = needsVerification
    ? 'Verify email'
    : mode === 'sign-in'
      ? 'Sign in'
      : mode === 'sign-up'
        ? 'Sign up'
        : mode === 'forgot'
          ? step === 'request'
            ? 'Send reset code'
            : 'Reset password'
          : step === 'request'
            ? 'Send code'
            : 'Verify & sign in'

  const showPassword = !needsVerification && mode === 'sign-in'
  const showSignUpPassword = !needsVerification && mode === 'sign-up'
  const showCode =
    needsVerification ||
    (mode === 'otp' && step === 'verify') ||
    (mode === 'forgot' && step === 'verify')
  const showNewPassword = mode === 'forgot' && step === 'verify'
  const emailDisabled =
    needsVerification || (step === 'verify' && (mode === 'otp' || mode === 'forgot'))

  return (
    <AuthLayout
      headline="Identify opportunities to reduce cloud costs."
      subtitle="Sign in to scan Azure resource groups and receive an AI-powered cost analysis with actionable recommendations."
    >
      <div className="mb-6 text-center lg:text-left">
        <div className="text-3xl">🔍</div>
        <h1 className="mt-2 text-xl font-semibold text-zinc-100">
          AI Cloud Cost Detective
        </h1>
        <p className="mt-1 text-sm text-zinc-500">{subtitle}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <label className="block">
          <span className="mb-1.5 block text-sm text-zinc-400">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            disabled={emailDisabled}
            className={`${inputCls} disabled:bg-zinc-800 disabled:text-zinc-500`}
            placeholder="you@example.com"
          />
        </label>

        {showPassword && (
          <label className="block">
            <span className="mb-1.5 block text-sm text-zinc-400">Password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className={inputCls}
              placeholder="••••••••"
            />
          </label>
        )}

        {showSignUpPassword && (
          <label className="block">
            <span className="mb-1.5 block text-sm text-zinc-400">Password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className={inputCls}
              placeholder="At least8 characters"
            />
          </label>
        )}

        {showNewPassword && (
          <label className="block">
            <span className="mb-1.5 block text-sm text-zinc-400">New password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              className={inputCls}
              placeholder="At least8 characters"
            />
          </label>
        )}

        {showCode && (
          <label className="block">
            <span className="mb-1.5 block text-sm text-zinc-400">
              {mode === 'forgot' ? 'Reset code' : 'Verification code'}
            </span>
            <input
              type="text"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              placeholder="123456"
              value={code}
              onChange={e => setCode(e.target.value)}
              className={codeCls}
            />
          </label>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-md border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm text-red-300"
          >
            {error}
          </p>
        )}
        {info && (
          <p
            role="status"
            className="rounded-md border border-emerald-900/60 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-300"
          >
            {info}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy && (
            <span
              aria-hidden
              className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
            />
          )}
          {submitLabel}
        </button>
      </form>

      <div className="mt-4 flex flex-col items-center gap-2 text-center">
        {mode === 'sign-in' && !needsVerification && (
          <>
            <button type="button" className={linkCls} onClick={() => switchMode('otp')}>
              Sign in with email code instead
            </button>
            <button type="button" className={linkCls} onClick={() => switchMode('forgot')}>
              Forgot password?
            </button>
            <button type="button" className={linkCls} onClick={() => switchMode('sign-up')}>
              Need an account? Sign up
            </button>
          </>
        )}
        {mode === 'sign-up' && !needsVerification && (
          <button type="button" className={linkCls} onClick={() => switchMode('sign-in')}>
            Already have an account? Sign in
          </button>
        )}
        {(mode === 'forgot' || mode === 'otp') && (
          <button type="button" className={linkCls} onClick={() => switchMode('sign-in')}>
            ← Back to sign in
          </button>
        )}
        {needsVerification && (
          <button
            type="button"
            className={linkCls}
            onClick={() => {
              setNeedsVerification(false)
              setMode('sign-up')
              setCode('')
              setInfo(null)
              setError(null)
              setStep('request')
            }}
          >
            ← Back to sign up
          </button>
        )}
      </div>
    </AuthLayout>
  )
}
