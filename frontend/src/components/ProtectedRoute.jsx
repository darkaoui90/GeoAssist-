import { Navigate, Outlet } from 'react-router-dom'
import useAuth from '../hooks/useAuth'

export default function ProtectedRoute({ role }) {
  const { user, loading } = useAuth()
  if (loading)
    return (
      <p className="page-message" role="status">
        Checking your session...
      </p>
    )
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to="/unauthorized" replace />
  return <Outlet />
}
