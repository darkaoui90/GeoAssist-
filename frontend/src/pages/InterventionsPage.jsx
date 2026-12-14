import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getInterventions } from '../services/interventionService'
import { errorMessage } from '../services/api'
import { statusLabels } from '../components/statusLabels'
import InterventionTable from '../components/InterventionTable'
import Feedback from '../components/Feedback'

export default function InterventionsPage() {
  const [reports, setReports] = useState([])
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const location = useLocation()

  useEffect(() => {
    let ignore = false
    getInterventions(status)
      .then((data) => {
        if (!ignore) setReports(data)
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
  }, [status])

  function changeStatus(event) {
    setStatus(event.target.value)
    setLoading(true)
    setError('')
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">FOLLOW YOUR REQUESTS</p>
          <h1>Interventions</h1>
          <p className="muted">From the first report to a completed repair.</p>
        </div>
        <Link className="button" to="/client/interventions/new">
          + Report a breakdown
        </Link>
      </div>
      <Feedback loading={loading} error={error} success={location.state?.success} />
      <section className="card">
        <div className="card-heading">
          <h2>Your interventions</h2>
          <div className="filter">
            <label htmlFor="status-filter">Filter by status</label>
            <select id="status-filter" value={status} onChange={changeStatus}>
              <option value="">All statuses</option>
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {!loading && !error && <InterventionTable interventions={reports} />}
      </section>
    </>
  )
}
