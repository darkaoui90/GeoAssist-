import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import { errorMessage } from '../services/api'
import Feedback from '../components/Feedback'

export default function LoginPage() {
  const { user, loading, login, error: sessionError } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login(email, password)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading)
    return (
      <p role="status" className="page-message">
        Checking your session...
      </p>
    )
  if (user) return <Navigate to={user.role === 'client' ? '/client' : '/technicien'} replace />
  return (
    <main className="login-page">
      <section className="login-intro">
        <span className="eyebrow">NADOR · LOCAL FIELD SUPPORT</span>
        <h1>
          Every site.
          <br />A little closer.
        </h1>
        <p>Report a breakdown and follow its progress, from the first report to resolution.</p>
        <div className="login-map-art" aria-hidden="true">
          <span>NADOR</span>
          <i />
          <i />
          <i />
        </div>
        <p className="muted-light">One connected workspace for clients and technicians.</p>
      </section>
      <section className="login-panel">
        <div className="login-card">
          <div className="brand">
            <span className="brand-icon">G</span> GeoAssist
          </div>
          <h2>Welcome back</h2>
          <p className="muted">Sign in to your workspace.</p>
          <Feedback error={error || sessionError} />
          <form onSubmit={handleSubmit}>
            <label>
              Email
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button className="button" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          <p className="muted login-help">
            Use an existing GeoAssist account. Access depends on your assigned role.
          </p>
        </div>
      </section>
    </main>
  )
}
