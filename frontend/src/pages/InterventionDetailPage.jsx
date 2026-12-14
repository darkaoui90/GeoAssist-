import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import { getIntervention } from '../services/interventionService'
import { errorMessage } from '../services/api'
import { formatDate } from '../components/statusLabels'
import StatusBadge from '../components/StatusBadge'
import Feedback from '../components/Feedback'

export default function InterventionDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    getIntervention(id)
      .then((data) => {
        if (!ignore) {
          setReport(data)
          setError('')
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
  }, [id])

  function actorName(actorId) {
    if (actorId === (user._id || user.id)) return 'You'
    return actorId === report.technician ? 'Assigned technician' : 'Client'
  }

  const isCurrentReport = report?._id === id

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">INTERVENTION DETAILS</p>
          <h1>{isCurrentReport ? report.title : 'Intervention'}</h1>
          <p className="muted">Follow the request and its recorded history.</p>
        </div>
        <Link className="button secondary" to="/client/interventions">
          Back to interventions
        </Link>
      </div>
      <Feedback loading={loading || (!error && !isCurrentReport)} error={error} />
      {!loading && !error && isCurrentReport && (
        <div className="detail-grid">
          <div>
            <section className="card">
              <div className="card-heading">
                <h2>Breakdown summary</h2>
                <StatusBadge status={report.status} />
              </div>
              <p className="description">{report.description}</p>
              <dl>
                <dt>Site</dt>
                <dd>{report.site?.name || 'Unavailable site'}</dd>
                <dt>Address</dt>
                <dd>{report.site?.address || '—'}</dd>
                <dt>Sector</dt>
                <dd>{report.secteur?.label || 'Unavailable sector'}</dd>
                <dt>Created</dt>
                <dd>{formatDate(report.createdAt)}</dd>
                <dt>Completed</dt>
                <dd>{formatDate(report.closedAt)}</dd>
                <dt>Position</dt>
                <dd>
                  {report.location.coordinates.join(', ')} <small>[longitude, latitude]</small>
                </dd>
              </dl>
            </section>
            <section className="card">
              <h2>Notes</h2>
              {report.notes.length ? (
                report.notes.map((note) => (
                  <article key={note._id}>
                    <p className="description">{note.text}</p>
                    <p className="form-help">
                      {actorName(note.author)} · {formatDate(note.date)}
                    </p>
                  </article>
                ))
              ) : (
                <p className="muted">No notes yet.</p>
              )}
            </section>
          </div>
          <section className="card">
            <h2>Status history</h2>
            <ol className="timeline">
              {report.history.map((entry, index) => (
                <li key={entry._id || index}>
                  <StatusBadge status={entry.status} />
                  <p>
                    {actorName(entry.actor)} · {formatDate(entry.date)}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </>
  )
}
