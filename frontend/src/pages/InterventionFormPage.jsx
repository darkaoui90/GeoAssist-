import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getSites } from '../services/siteService'
import { createIntervention } from '../services/interventionService'
import { errorMessage } from '../services/api'
import Feedback from '../components/Feedback'

export default function InterventionFormPage() {
  const navigate = useNavigate()
  const [sites, setSites] = useState([])
  const [form, setForm] = useState({ title: '', description: '', site: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    getSites()
      .then((data) => {
        if (!ignore) setSites(data.filter((site) => site.secteur?.active))
      })
      .catch((requestError) => {
        if (!ignore) setError(errorMessage(requestError))
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [])

  function changeField(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!form.title.trim() || !form.description.trim()) {
      setError('Title and description cannot be blank.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await createIntervention({
        title: form.title.trim(),
        description: form.description.trim(),
        site: form.site,
      })
      navigate('/client/interventions', { state: { success: 'Breakdown reported successfully.' } })
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const selectedSite = sites.find((site) => site._id === form.site)
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">REQUEST LOCAL SUPPORT</p>
          <h1>Report a breakdown</h1>
          <p className="muted">Tell the technician what happened and where.</p>
        </div>
        <Link className="button secondary" to="/client/interventions">
          Back to interventions
        </Link>
      </div>
      <Feedback loading={loading} error={error} />
      {!loading && !error && sites.length === 0 && (
        <section className="card empty">
          <p>No sites with an active sector are available.</p>
          <Link className="button" to="/client/sites/new">
            Add a site
          </Link>
        </section>
      )}
      {!loading && sites.length > 0 && (
        <section className="card">
          <form onSubmit={handleSubmit}>
            <label htmlFor="report-site">Site</label>
            <select
              id="report-site"
              name="site"
              required
              value={form.site}
              onChange={changeField}
              disabled={saving}
            >
              <option value="">Select one of your sites</option>
              {sites.map((site) => (
                <option key={site._id} value={site._id}>
                  {site.name} — {site.secteur.label}
                </option>
              ))}
            </select>
            {selectedSite && (
              <p className="notice">
                Sector: {selectedSite.secteur.label}. The report uses this site's saved position.
              </p>
            )}
            <label>
              Title
              <input name="title" required value={form.title} onChange={changeField} />
            </label>
            <label>
              Description
              <textarea
                name="description"
                required
                value={form.description}
                onChange={changeField}
                placeholder="Describe the problem and its impact."
              />
            </label>
            <p className="form-help">
              Your report starts as “Awaiting assignment”. The server records your account, the
              site's location and the creation date automatically.
            </p>
            <div className="actions">
              <button className="button" disabled={saving}>
                {saving ? 'Submitting…' : 'Submit report'}
              </button>
              <Link className="button secondary" to="/client/interventions">
                Cancel
              </Link>
            </div>
          </form>
        </section>
      )}
    </>
  )
}
