import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getSites, getActiveSectors, saveSite } from '../services/siteService'
import { getInterventions } from '../services/interventionService'
import { errorMessage } from '../services/api'
import NadorMap from '../components/NadorMap'
import Feedback from '../components/Feedback'

export default function SiteFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [sites, setSites] = useState([])
  const [sectors, setSectors] = useState([])
  const [locked, setLocked] = useState(false)
  const [form, setForm] = useState({
    name: '',
    address: '',
    secteur: '',
    longitude: '',
    latitude: '',
  })
  const [loading, setLoading] = useState(true)
  const [loadedFor, setLoadedFor] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    async function loadForm() {
      try {
        const [siteList, sectorList, reports] = await Promise.all([
          getSites(),
          getActiveSectors(),
          getInterventions(),
        ])
        const site = id ? siteList.find((item) => item._id === id) : null
        if (id && !site) {
          if (!ignore) setError('Site not found in your account.')
          return
        }
        if (ignore) return
        setSites(siteList)
        // Keep a saved inactive sector visible while editing; it is not a new choice.
        setSectors(
          site?.secteur && !sectorList.some((sector) => sector._id === site.secteur._id)
            ? [...sectorList, site.secteur]
            : sectorList
        )
        if (site) {
          setLocked(reports.some((report) => report.site?._id === id))
          setForm({
            name: site.name,
            address: site.address,
            secteur: site.secteur?._id || '',
            longitude: String(site.location.coordinates[0]),
            latitude: String(site.location.coordinates[1]),
          })
        }
        setError('')
        setLoadedFor(id || 'new')
      } catch (requestError) {
        if (!ignore) setError(errorMessage(requestError))
      } finally {
        if (!ignore) setLoading(false)
      }
    }
    loadForm()
    return () => {
      ignore = true
    }
  }, [id])

  function changeField(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  function selectPosition(coordinates) {
    setForm({ ...form, longitude: String(coordinates[0]), latitude: String(coordinates[1]) })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!form.name.trim() || !form.address.trim()) {
      setError('Name and address cannot be blank.')
      return
    }
    setSaving(true)
    setError('')
    const data = { name: form.name.trim(), address: form.address.trim() }
    // A locked site's geographic fields are deliberately left out of the PATCH.
    if (!locked) {
      data.secteur = form.secteur
      data.location = {
        type: 'Point',
        coordinates: [Number(form.longitude), Number(form.latitude)],
      }
    }
    try {
      await saveSite(id, data)
      navigate('/client/sites', {
        state: { success: id ? 'Site updated successfully.' : 'Site created successfully.' },
      })
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const longitude = Number(form.longitude),
    latitude = Number(form.latitude)
  const position =
    form.longitude !== '' &&
    form.latitude !== '' &&
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    Math.abs(longitude) <= 180 &&
    Math.abs(latitude) <= 90
      ? [longitude, latitude]
      : null
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SITE MANAGEMENT</p>
          <h1>{id ? 'Edit site' : 'Add a site'}</h1>
          <p className="muted">Choose a sector and a precise position in Nador.</p>
        </div>
        <Link className="button secondary" to="/client/sites">
          Back to sites
        </Link>
      </div>
      <Feedback loading={loading || (!error && loadedFor !== (id || 'new'))} error={error} />
      {!loading && loadedFor === (id || 'new') && (
        <section className="card">
          {locked && (
            <p className="notice">
              This site has interventions. Its sector and position are locked. You can still edit
              its name and address.
            </p>
          )}
          <form onSubmit={handleSubmit}>
            <div className="form-columns">
              <div>
                <label>
                  Site name
                  <input name="name" required value={form.name} onChange={changeField} />
                </label>
                <br />
                <label>
                  Address
                  <input name="address" required value={form.address} onChange={changeField} />
                </label>
                <br />
                <label htmlFor="site-sector">Sector</label>
                <select
                  id="site-sector"
                  name="secteur"
                  required
                  disabled={locked || saving}
                  value={form.secteur}
                  onChange={changeField}
                >
                  <option value="">Select a sector</option>
                  {sectors.map((sector) => (
                    <option key={sector._id} value={sector._id} disabled={!sector.active}>
                      {sector.label}
                      {!sector.active ? ' (inactive)' : ''}
                    </option>
                  ))}
                </select>
                <br />
                <div className="form-grid">
                  <label>
                    Longitude
                    <input
                      name="longitude"
                      type="number"
                      step="any"
                      min="-180"
                      max="180"
                      required
                      disabled={locked || saving}
                      value={form.longitude}
                      onChange={changeField}
                    />
                  </label>
                  <label>
                    Latitude
                    <input
                      name="latitude"
                      type="number"
                      step="any"
                      min="-90"
                      max="90"
                      required
                      disabled={locked || saving}
                      value={form.latitude}
                      onChange={changeField}
                    />
                  </label>
                </div>
                <p className="form-help">
                  GeoJSON order: [longitude, latitude]. Pick a location within the Nador project
                  area.
                </p>
              </div>
              <NadorMap
                sites={sites}
                position={position}
                onPositionChange={selectPosition}
                disabled={locked || saving}
              />
            </div>
            <div className="actions">
              <button className="button" disabled={saving || sectors.length === 0}>
                {saving ? 'Saving…' : 'Save site'}
              </button>
              <Link className="button secondary" to="/client/sites">
                Cancel
              </Link>
            </div>
          </form>
        </section>
      )}
    </>
  )
}
