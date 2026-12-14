import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import { getSites } from '../services/siteService'
import { getInterventions } from '../services/interventionService'
import { errorMessage } from '../services/api'
import Feedback from '../components/Feedback'
import InterventionTable from '../components/InterventionTable'
import NadorMap from '../components/NadorMap'

export default function ClientDashboard() {
  const { user } = useAuth()
  const [sites, setSites] = useState([])
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    Promise.all([getSites(), getInterventions()])
      .then(([siteList, reportList]) => {
        if (!ignore) {
          setSites(siteList)
          setReports(reportList)
        }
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

  const openCount = reports.filter((report) => report.status !== 'terminee').length
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CLIENT OVERVIEW</p>
          <h1>Hello, {user.name}</h1>
          <p className="muted">A clear view of your sites and local support requests.</p>
        </div>
        <Link className="button" to="/client/interventions/new">
          + Report a breakdown
        </Link>
      </div>
      <Feedback loading={loading} error={error} />
      {!loading && !error && (
        <>
          <div className="metrics">
            <section className="card metric">
              <p>Registered sites</p>
              <strong>{sites.length}</strong>
              <span>Your locations in Nador</span>
            </section>
            <section className="card metric">
              <p>Open interventions</p>
              <strong>{openCount}</strong>
              <span>Awaiting assignment or being handled</span>
            </section>
            <section className="card metric">
              <p>Completed interventions</p>
              <strong>{reports.length - openCount}</strong>
              <span>Resolved support requests</span>
            </section>
          </div>
          <section className="card">
            <div className="card-heading">
              <h2>Recent interventions</h2>
              <Link to="/client/interventions">View all interventions →</Link>
            </div>
            <InterventionTable interventions={reports.slice(0, 4)} />
          </section>
          <section className="card">
            <div className="card-heading">
              <h2>Your sites in Nador</h2>
              <Link to="/client/sites">Manage sites →</Link>
            </div>
            <NadorMap sites={sites} />
          </section>
        </>
      )}
    </>
  )
}
