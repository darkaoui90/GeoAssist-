import { useEffect, useState } from 'react'
import AuthContext from './AuthContext'
import { getMe, loginRequest } from '../services/authService'
import { errorMessage } from '../services/api'

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  function logout() {
    localStorage.removeItem('geoassist-token')
    setUser(null)
    setError('')
  }

  useEffect(() => {
    let ignore = false
    async function restoreSession() {
      try {
        if (localStorage.getItem('geoassist-token')) {
          const currentUser = await getMe()
          if (!ignore) setUser(currentUser)
        }
      } catch (requestError) {
        if (!ignore) setError(errorMessage(requestError))
      } finally {
        if (!ignore) setLoading(false)
      }
    }
    restoreSession()
    window.addEventListener('session-expired', logout)
    return () => {
      ignore = true
      window.removeEventListener('session-expired', logout)
    }
  }, [])

  async function login(email, password) {
    const result = await loginRequest(email, password)
    localStorage.setItem('geoassist-token', result.token)
    setUser(result.user)
    setError('')
  }

  return (
    <AuthContext.Provider value={{ user, loading, error, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}
