import { Link } from 'react-router-dom'

export default function MessagePage({ forbidden = false }) {
  return (
    <main className="message-page">
      <span className="eyebrow">GEOASSIST · {forbidden ? '403' : '404'}</span>
      <h1>{forbidden ? 'Access restricted' : 'Page not found'}</h1>
      <p>
        {forbidden
          ? 'Your account does not have access to this workspace.'
          : 'This address does not match a page in GeoAssist.'}
      </p>
      <Link className="button" to="/">
        Go to my workspace
      </Link>
    </main>
  )
}
