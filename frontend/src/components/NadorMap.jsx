import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  TileLayer,
  Tooltip,
  useMapEvents,
} from 'react-leaflet'
import { sectors, mapCenter } from '../services/nador'
import 'leaflet/dist/leaflet.css'

// GeoJSON stores [longitude, latitude]; Leaflet uses [latitude, longitude].

function MapClick({ onPositionChange }) {
  useMapEvents({
    click(event) {
      onPositionChange([Number(event.latlng.lng.toFixed(6)), Number(event.latlng.lat.toFixed(6))])
    },
  })
  return null
}

export default function NadorMap({
  sites = [],
  position = null,
  onPositionChange,
  disabled = false,
}) {
  return (
    <section aria-label="Nador sector map">
      <MapContainer center={mapCenter} zoom={12} className="nador-map" scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {sectors.features.map((feature) => (
          <GeoJSON
            key={feature.properties.code}
            data={feature}
            style={{ color: '#426ec1', weight: 1.5, fillOpacity: 0.07 }}
          >
            <Tooltip sticky>
              <strong>{feature.properties.name_fr}</strong>
              <br />
              <span lang="ar" dir="rtl">
                {feature.properties.name_ar}
              </span>
              <br />
              {feature.properties.code}
            </Tooltip>
          </GeoJSON>
        ))}
        {sites
          .filter((site) => site.location?.coordinates)
          .map((site) => (
            <CircleMarker
              key={site._id}
              center={[site.location.coordinates[1], site.location.coordinates[0]]}
              radius={6}
              pathOptions={{ color: '#174bc4', fillOpacity: 1 }}
            >
              <Tooltip>{site.name}</Tooltip>
            </CircleMarker>
          ))}
        {position && (
          <CircleMarker
            center={[position[1], position[0]]}
            radius={9}
            pathOptions={{ color: '#e47a22', fillOpacity: 0.85 }}
          >
            <Tooltip>Selected site position</Tooltip>
          </CircleMarker>
        )}
        {onPositionChange && !disabled && <MapClick onPositionChange={onPositionChange} />}
      </MapContainer>
      <div className="map-key">
        <span>
          <i className="site-key" />
          Your sites
        </span>
        {position && (
          <span>
            <i className="selected-key" />
            Selected position
          </span>
        )}
      </div>
      <p className="map-caption">
        13 Nador sectors · Boundaries are illustrative and not officially verified.
      </p>
      {onPositionChange && !disabled && (
        <p className="map-caption">
          Click the map to select a site in Nador. The sector is chosen separately in the form.
        </p>
      )}
    </section>
  )
}
