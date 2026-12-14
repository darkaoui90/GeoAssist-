import { Link } from 'react-router-dom'
import StatusBadge from './StatusBadge'
import { formatDate } from './statusLabels'

export default function InterventionTable({ interventions }) {
  if (interventions.length === 0) return <p className="empty">No interventions found.</p>
  return (
    <>
      <div
        className="table-wrap"
        tabIndex="0"
        aria-label="Interventions table, scroll for more columns"
      >
        <table>
          <thead>
            <tr>
              <th>Intervention</th>
              <th>Sector</th>
              <th>Status</th>
              <th>Created</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {interventions.map((report) => (
              <tr key={report._id}>
                <td>
                  <strong>{report.title}</strong>
                  <small>{report.site?.name || 'Unavailable site'}</small>
                </td>
                <td>{report.secteur?.label || 'Unavailable sector'}</td>
                <td>
                  <StatusBadge status={report.status} />
                </td>
                <td>{formatDate(report.createdAt)}</td>
                <td>
                  <Link
                    aria-label={'View ' + report.title}
                    to={'/client/interventions/' + report._id}
                  >
                    View details
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="table-help">Swipe the table to see all columns and actions.</p>
    </>
  )
}
