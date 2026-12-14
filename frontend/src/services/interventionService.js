import api from './api'

export async function getInterventions(status = '') {
  const response = await api.get('/interventions', { params: status ? { status } : {} })
  return response.data
}

export async function getIntervention(id) {
  const response = await api.get('/interventions/' + id)
  return response.data
}

export async function createIntervention(data) {
  const response = await api.post('/interventions', data)
  return response.data
}
