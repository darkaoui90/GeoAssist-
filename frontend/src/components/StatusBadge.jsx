import { statusLabels } from './statusLabels'

export default function StatusBadge({ status }) {
  return <span className={'status status-' + status}>{statusLabels[status] || status}</span>
}
