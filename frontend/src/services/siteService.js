import api from './api'
import { sectorCodes } from './nador'

export async function getSites() {
  const response = await api.get('/sites')
  return response.data
}

export async function getActiveSectors() {
  const response = await api.get('/secteurs', { params: { active: true } })
  return response.data.filter((sector) => sectorCodes.includes(sector.code))
}

export async function saveSite(id, data) {
  const response = id ? await api.patch('/sites/' + id, data) : await api.post('/sites', data)
  return response.data
}
