import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar.jsx'
import { useAuth } from '../auth/useAuth.js'
import './AuthPages.css'

function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { user, isLoading, isSubmitting, error, login, register, verifyEmail, clearError } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [verificationPending, setVerificationPending] = useState(false)
  const [code, setCode] = useState('')
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'STUDENT',
  })

  if (isLoading) return <main className="auth-loading" role="status">Checking your session…</main>
  if (user) return <Navigate to="/" replace />

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setFormError('')
    clearError()
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setFormError('')
    if (isRegister && !verificationPending && new TextEncoder().encode(form.password).length > 72) {
      setFormError('Password must be at most 72 UTF-8 bytes.')
      return
    }
    try {
      let result
      if (verificationPending) {
        result = await verifyEmail({ email: form.email, password: form.password, code: code.trim() })
      } else if (isRegister) {
        result = await register(form)
      } else {
        result = await login({ email: form.email, password: form.password })
      }

      if (result?.verificationRequired) {
        setVerificationPending(true)
        return
      }

      const destination = location.state?.from?.pathname || '/'
      navigate(destination, { replace: true })
    } catch (requestError) {
      setFormError(requestError.message)
    }
  }

  return (
    <div className="site-shell auth-page-shell">
      <Navbar />
      <main className="auth-page-main page-width">
        <section className="auth-panel" aria-labelledby="auth-heading">
          <p className="auth-eyebrow">CampusFind account</p>
          <h1 id="auth-heading">{isRegister ? 'Join your campus network.' : 'Welcome back.'}</h1>
          <p className="auth-intro">
            {isRegister
              ? 'Create an account to connect with your campus community.'
              : 'Sign in to continue to CampusFind.'}
          </p>

          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && !verificationPending && (
              <>
                <label>
                  Full name
                  <input
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    minLength={2}
                    maxLength={120}
                    required
                    value={form.fullName}
                    onChange={handleChange}
                  />
                </label>
                <label>
                  Account type
                  <select name="role" required value={form.role} onChange={handleChange}>
                    <option value="STUDENT">Student</option>
                    <option value="FACULTY">Faculty</option>
                  </select>
                </label>
              </>
            )}
            <label>
              Email address
              <input
                name="email"
                readOnly={verificationPending}
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                value={form.email}
                onChange={handleChange}
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                minLength={isRegister ? 8 : undefined}
                maxLength={128}
                required
                value={form.password}
                onChange={handleChange}
              />
              {isRegister && <span className="auth-field-help">Use at least 8 characters and at most 72 UTF-8 bytes.</span>}
            </label>
            {verificationPending && (
              <>
                <p role="status">Enter the verification code sent to your email.</p>
                <label>
                  Verification code
                  <input value={code} onChange={event => setCode(event.target.value)} autoComplete="one-time-code" required />
                </label>
                <button type="button" onClick={() => { setVerificationPending(false); setCode(''); setFormError(''); clearError() }}>Start over</button>
              </>
            )}
            {(formError || error) && (
              <p className="auth-error" role="alert">{formError || error}</p>
            )}
            <button className="auth-submit" type="submit" disabled={isSubmitting}>
              {verificationPending ? (isSubmitting ? 'Verifying…' : 'Verify email') : isSubmitting
                ? (isRegister ? 'Creating account…' : 'Signing in…')
                : (isRegister ? 'Create account' : 'Login')}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : 'New to CampusFind?'}{' '}
            <Link to={isRegister ? '/login' : '/register'}>
              {isRegister ? 'Login' : 'Create an account'}
            </Link>
          </p>
        </section>
      </main>
    </div>
  )
}

export default AuthPage
