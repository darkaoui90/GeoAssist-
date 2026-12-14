export const statusLabels = {
  a_prendre_en_charge: 'Awaiting assignment',
  affectee: 'Assigned',
  en_cours: 'In progress',
  terminee: 'Completed',
}

export function formatDate(value) {
  return value
    ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : '—'
}
