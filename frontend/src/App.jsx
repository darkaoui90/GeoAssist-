import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import AppLayout from './layouts/AppLayout'
import LoginPage from './pages/LoginPage'
import TechnicianDashboard from './pages/TechnicianDashboard'
import MessagePage from './pages/MessagePage'
import SitesPage from './pages/SitesPage'
import SiteFormPage from './pages/SiteFormPage'
import ClientDashboard from './pages/ClientDashboard'
import InterventionsPage from './pages/InterventionsPage'
import InterventionFormPage from './pages/InterventionFormPage'
import InterventionDetailPage from './pages/InterventionDetailPage'
import './App.css'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute role="client" />}>
        <Route element={<AppLayout />}>
          <Route path="/client" element={<ClientDashboard />} />
          <Route path="/client/sites" element={<SitesPage />} />
          <Route path="/client/sites/new" element={<SiteFormPage key="new" />} />
          <Route path="/client/sites/:id/edit" element={<SiteFormPage />} />
          <Route path="/client/interventions" element={<InterventionsPage />} />
          <Route path="/client/interventions/new" element={<InterventionFormPage />} />
          <Route path="/client/interventions/:id" element={<InterventionDetailPage />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="technicien" />}>
        <Route element={<AppLayout />}>
          <Route path="/technicien" element={<TechnicianDashboard />} />
        </Route>
      </Route>
      <Route path="/unauthorized" element={<MessagePage forbidden />} />
      <Route path="*" element={<MessagePage />} />
    </Routes>
  )
}
