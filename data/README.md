# Nador geographical reference

`nador-sectors.geojson` is an unchanged copy of the user-supplied `Nador_GeoAssist_enriched (1).geojson`.

- SHA-256: `5196cd82da88b794d7ccc912b41689db29188b2b2970d4bb496974efdb1450d9`.
- 13 Polygon features with exact codes and French/Arabic names retained.
- Coordinates use longitude, latitude (CRS84).
- Each feature supplies an interior representative point for fictitious demonstration positions.
- Boundaries and administrative status are unverified. No city-wide official boundary was supplied or fabricated.
- Original metadata and provenance links are preserved; their presence does not imply independent verification of those sources.

The backend config (used by the seed, nearby search, assignment and statistics sector filtering) and frontend Leaflet preview read this one file. Keep polygons separate from the Point fields on users, sites and interventions. See the root testing and code guides for usage.
