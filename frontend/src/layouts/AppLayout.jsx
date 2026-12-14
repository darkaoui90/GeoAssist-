import { Link, NavLink, Outlet } from 'react-router-dom'
import useAuth from '../hooks/useAuth'

export default function AppLayout() {
  const { user, logout } = useAuth()
  const isClient = user.role === 'client'
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to={isClient ? '/client' : '/technicien'}>
          <span className="brand-icon">G</span> GeoAssist
        </Link>
        <p className="sidebar-caption">LOCAL SUPPORT · NADOR</p>
        <nav aria-label="Main navigation">
          <NavLink end to={isClient ? '/client' : '/technicien'}>
            Overview
          </NavLink>
          {isClient && (
            <>
              <NavLink to="/client/sites">My sites</NavLink>
              <NavLink to="/client/interventions">Interventions</NavLink>
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <span className="area-dot" /> Nador, Morocco<p>13 sectors · one local service</p>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>{isClient ? 'Client workspace' : 'Technician workspace'}</span>
          <div>
            <span className="user-name">{user.name}</span>
            <button className="button secondary small" onClick={logout}>
              Log out
            </button>
          </div>
        </header>
        <main id="main-content">
          <Outlet />
        </main>
        <footer>GeoAssist · Nador project demonstration</footer>
      </div>
    </div>
  )
}
