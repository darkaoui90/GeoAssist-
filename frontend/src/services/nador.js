import sectorsText from '../../../data/nador-sectors.geojson?raw'

export const sectors = JSON.parse(sectorsText)
export const sectorCodes = sectors.features.map((feature) => feature.properties.code)
const centre = sectors.features.find((feature) => feature.properties.code === 'NDR-AREA-007')
export const mapCenter = [centre.properties.anchor_lat, centre.properties.anchor_lon]
