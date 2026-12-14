import useAuth from '../hooks/useAuth'

export default function TechnicianDashboard() {
  const { user } = useAuth()
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">TECHNICIAN WORKSPACE</p>
          <h1>Hello, {user.name}</h1>
          <p className="muted">Your GeoAssist account is connected.</p>
        </div>
        <span className="tag">Nador only</span>
      </div>
      <section className="card">
        <h2>Ready for the next step</h2>
        <p>
          This basic dashboard confirms your technician access. Mission search, availability and
          lifecycle controls will be added in a later phase.
        </p>
        <dl>
          <dt>Account</dt>
          <dd>{user.email}</dd>
          <dt>Role</dt>
          <dd>Technician</dd>
        </dl>
      </section>
    </>
  )
}
