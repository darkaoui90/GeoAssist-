import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getSites } from '../services/siteService'
import { errorMessage } from '../services/api'
import Feedback from '../components/Feedback'
import NadorMap from '../components/NadorMap'

export default function SitesPage() {
  const [sites, setSites] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const location = useLocation()

  useEffect(() => {
    let ignore = false
    getSites()
      .then((data) => {
        if (!ignore) setSites(data)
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

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR LOCAL NETWORK</p>
          <h1>My sites</h1>
          <p className="muted">Manage the places where your team needs support.</p>
        </div>
        <Link className="button" to="/client/sites/new">
          + Add a site
        </Link>
      </div>
      <Feedback loading={loading} error={error} success={location.state?.success} />
      {!loading && !error && (
        <>
          <section className="card">
            <div className="card-heading">
              <h2>Registered sites</h2>
              <span className="tag">{sites.length} sites</span>
            </div>
            {sites.length === 0 ? (
              <p className="empty">No sites yet. Add your first site in Nador.</p>
            ) : (
              <>
                <div
                  className="table-wrap"
                  tabIndex="0"
                  aria-label="Sites table, scroll for more columns"
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Site</th>
                        <th>Sector</th>
                        <th>Position [lng, lat]</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sites.map((site) => (
                        <tr key={site._id}>
                          <td>
                            <strong>{site.name}</strong>
                            <small>{site.address}</small>
                          </td>
                          <td>
                            {site.secteur?.label || 'Unavailable sector'}
                            {site.secteur?.active === false && <small>Inactive</small>}
                          </td>
                          <td>
                            {site.location.coordinates.map((value) => value.toFixed(5)).join(', ')}
                          </td>
                          <td>
                            <Link
                              aria-label={'Edit ' + site.name}
                              to={'/client/sites/' + site._id + '/edit'}
                            >
                              Edit site
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="table-help">Swipe the table to see all columns and actions.</p>
              </>
            )}
          </section>
          <section className="card">
            <h2>Your sites in Nador</h2>
            <NadorMap sites={sites} />
          </section>
        </>
      )}
    </>
  )
}
