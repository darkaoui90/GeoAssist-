import { GeoJSON, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import sectorsText from '../../../data/nador-sectors.geojson?raw'
import 'leaflet/dist/leaflet.css'

const sectors = JSON.parse(sectorsText)
const centre = sectors.features.find(feature => feature.properties.code === 'NDR-AREA-007')
// GeoJSON stores [longitude, latitude]; Leaflet's center prop uses [latitude, longitude].
const mapCenter = [centre.properties.anchor_lat, centre.properties.anchor_lon]

function NadorMap() {
  return (
    <section className="nador-map-section" aria-labelledby="map-title">
      <h2 id="map-title">Les 13 secteurs de Nador</h2>
      <p>Limites illustratives fournies pour le projet, non vérifiées officiellement.</p>
      <MapContainer center={mapCenter} zoom={12} className="nador-map" scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {sectors.features.map(feature => (
          <GeoJSON key={feature.properties.code} data={feature} style={{ color: '#086b72', weight: 2, fillOpacity: 0.15 }}>
            <Tooltip sticky>
              <strong>{feature.properties.name_fr}</strong><br />
              <span dir="rtl">{feature.properties.name_ar}</span><br />
              {feature.properties.code}
            </Tooltip>
          </GeoJSON>
        ))}
      </MapContainer>
      <ul className="nador-sector-list">
        {sectors.features.map(feature => (
          <li key={feature.properties.code}>
            <strong>{feature.properties.name_fr}</strong> — {feature.properties.code}
            {' · '}<span lang="ar" dir="rtl">{feature.properties.name_ar}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default NadorMap
