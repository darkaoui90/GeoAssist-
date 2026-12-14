# GeoAssist

GeoAssist is a work-in-progress geolocated intervention management application.

- `backend/`: Express and MongoDB service with user, sector, site, and intervention models.
- `frontend/`: React application built with Vite: login, client sites/reports, Nador maps and a basic technician dashboard.

## UML diagrams

- [Class diagram](docs/uml/diagramme-classes.md)
- [Use-case diagram](docs/uml/diagramme-cas-utilisation.md)

These are the supplied Mermaid diagram sources, preserved as provided under `docs/uml/`, outside both application folders.

## Nador geographical reference

GeoAssist operates in Nador only. `data/nador-sectors.geojson` is an unchanged copy of the supplied `Nador_GeoAssist_enriched (1).geojson`, shared by the seed and Leaflet preview. Use all 13 existing sector codes and exact French names; Arabic names and provenance remain in the file. The boundaries are illustrative and unverified, and the file contains no verified city-wide boundary.

`frontend/src/components/NadorMap.jsx` displays these polygons, names and codes and centers the map on the supplied Centre-ville representative point. The same map displays the client's saved sites and lets the site form select a position. Polygons are separate from the GeoJSON Points used for sites, technician positions and interventions. GeoJSON uses `[longitude, latitude]`; Leaflet's center prop uses `[latitude, longitude]`.

## Local development

Install dependencies with `npm ci` in both `backend/` and `frontend/`.

Copy `backend/.env.example` to `backend/.env`, then configure your MongoDB connection and a long random `JWT_SECRET`. Use Node.js 20.19+ and MongoDB 8+ (or Atlas). Start the backend with `npm run dev` from `backend/` and the frontend with `npm run dev` from `frontend/`.

The backend connects to MongoDB and initializes model indexes before listening on the configured port. Its health endpoint is `GET /api/health`.

### MongoDB transactions

Site updates and reports require a replica set or sharded cluster. Both requests write the same site inside a transaction, so concurrent requests cannot change its sector/location after a report. A failed report rolls back all writes. A standalone database returns 503 for these operations. Atlas already supports transactions.

For a separate local development database, run from the project root in PowerShell (requires `mongod` on PATH):

```powershell
New-Item -ItemType Directory -Force .data/rs0
mongod --dbpath .data/rs0 --replSet rs0 --port 27018 --bind_ip 127.0.0.1
```

Keep that terminal open. With MongoDB Shell (`mongosh`) installed, initialize it once from another terminal:

```powershell
mongosh "mongodb://127.0.0.1:27018/?directConnection=true" --eval 'rs.initiate({_id: "rs0", members: [{_id: 0, host: "127.0.0.1:27018"}]})'
```

Set `MONGO_URI=mongodb://127.0.0.1:27018/geoassist?replicaSet=rs0` in `backend/.env`. This uses a separate database directory and port; it does not migrate an existing standalone database. Alternatively, use an existing replica set's URI. Do not initialize a replica set on an existing database without first planning its migration.

### Initial accounts and sectors

Run `npm run seed` from `backend/` against a transaction-capable database. In an empty database it creates two clients, two technicians, all 13 Nador sectors, seven localized sites and thirteen interventions across all four statuses. New demo technician positions and site positions use supplied representative points; report positions are copied from their sites. Addresses are fictitious, not verified entrances. Assigned/started/finished records are fixtures, and the Phase 3 endpoints can process those missions normally.

Phase 4 preserves the original six-site/ten-intervention IDs and adds one statistics site (`107`) and three records (`211`–`213`) using the existing stable demo-ID helper. For client 1 in `NDR-AREA-008` (Quartier administratif), two reports resolve in 30 and 90 minutes and one remains open: total 3, completed 2, average 60 minutes. Their creation day is two UTC days before their first insertion; reruns preserve those dates. Existing user records in that sector can add to these totals. Missing fixtures in inactive sectors are skipped rather than reactivating or rewriting the sector.

New fixtures use fictional maintenance scenarios, coherent dated histories and resolution notes. Active fixtures are recent; completed ones are older. Pending reports span Centre-ville and farther Nador representative points, so 0.1 km and 10 km searches produce different results for an eligible technician. The seed prints actual collection counts when it finishes.

The seed inserts missing records only. Stable demo IDs let reruns recognize sites/interventions after edits. It preserves passwords, edited names, statuses, sector activation and timestamps; inactive sectors and occupied technicians can cause new fixtures to be skipped. Historical intervention creation/history/closure dates are consistent. Demo logins are `client1@geoassist.ma`, `client2@geoassist.ma`, `tech1@geoassist.ma`, and `tech2@geoassist.ma`, with initial password `Demo123456!`.

No legacy sectors, sites or interventions are deleted, renamed, deactivated or relocated. An existing database may therefore retain its old sectors in API results; the seed adds the Nador records alongside them. Choose the `NDR-AREA-*` codes for Nador demonstrations. Any cleanup or migration of old records needs separate permission. The seed has been verified only against isolated test databases; run it yourself to add records to your configured development database.

### Phase 1 API

Send `Authorization: Bearer <token>` after `POST /api/auth/login` with `{ "email": "...", "password": "..." }`.

| Route | Access and result |
| --- | --- |
| `GET /api/auth/me` | Current profile without password |
| `GET /api/secteurs?active=true` | Client; sector catalog with optional boolean filter |
| `GET /api/sites` | Client's own sites |
| `POST /api/sites` | Client; `name`, `address`, active `secteur` ID and GeoJSON `location` |
| `PATCH /api/sites/:id` | Owner; name/address remain editable; sector/location freeze after the first report |
| `POST /api/interventions` | Client; required nonblank `title`, `description` and owned `site` ID; returns 201 |
| `GET /api/interventions` | Client's reports or technician's assigned missions; returns an array, newest first |
| `GET /api/interventions/:id` | Author or assigned technician; includes site name/address, sector, notes and history |

Example report body:

```json
{ "title": "Broken pump", "description": "Water is leaking", "site": "<site ObjectId>" }
```

Only these three fields are accepted. The server supplies the client, copied site sector/position, initial `a_prendre_en_charge` status, creation date and initial dated history entry. Filters combine: `GET /api/interventions?status=a_prendre_en_charge&secteur=<sector ObjectId>`. Valid statuses are `a_prendre_en_charge`, `affectee`, `en_cours`, `terminee`. Existing records remain readable if their sector becomes inactive.

Errors use `{ "message": "..." }`: 400 invalid input/filter or inactive sector; 401 authentication required; 403 wrong role or foreign site; 404 missing resource or inaccessible intervention; 409 forbidden site sector/location change; 503 transactions unavailable. Participant access always applies before returning intervention details.

### How the code fits together

- Routes apply authentication and role checks. Controllers read the request and send the service result.
- `interventionService.js` validates inputs, creates reports and adds ownership/assignment conditions to database queries.
- `siteTransaction.js` starts a transaction and increments the site's `__v` counter before either operation. Concurrent transactions writing that site conflict, and MongoDB retries with current data. Every query inside the callback uses the same session.
- `siteService.js` checks for existing interventions inside that transaction before changing sector/location. The `site` index makes this check efficient. No extra permanent lock field or data migration is needed.
- GeoJSON coordinates use `[longitude, latitude]`. The intervention stores a copy and its `2dsphere` index supports nearby search.
- Shared validators keep ID, text and request-field checks in one place. Central error handling converts failures to safe HTTP responses.

### Phase 2 API

All three endpoints require a technician's Bearer token. The authenticated user supplies the identity; request bodies cannot override it.

| Route | Request | 200 response |
| --- | --- | --- |
| `PATCH /api/techniciens/me/disponibilite` | `{ "available": true }` or false | `{ "available": true }` or false |
| `PATCH /api/techniciens/me/position` | `{ "location": { "type": "Point", "coordinates": [-2.9273164, 35.1778755] } }` | `{ location, positionUpdatedAt }`, with a server date |
| `GET /api/interventions/proches?radius=10` | One decimal radius between 0.1 and 50 km, inclusive | Array of at most five limited discovery results |

Availability defaults to false. Toggling it never changes an intervention. Position and its update date are written together in one MongoDB update, using the same strict GeoJSON validator as sites.

Search requires availability, a saved position and no mission in `affectee` or `en_cours`. Invalid bodies/points/radius return 400, invalid authentication 401, a client role 403, and unmet search prerequisites 409. A missing radius is invalid; there is no silent default. Plain decimal strings such as `0.1`, `10` and `50` are accepted; repeated values, scientific notation, whitespace, hexadecimal and nonnumeric input are rejected.

Each result contains only `_id`, `title`, `siteName`, `secteur` (`_id`, `code`, `label`) and `distanceKm`. The service starts its aggregation with `$geoNear`, explicitly uses the `location` geospatial index, multiplies the radius by 1000, filters unassigned pending reports to the 13 Nador sector codes, takes the nearest five and joins only the information needed for the response. Output distance is divided by 1000. These are straight-line distances, not driving routes. Existing pending reports in inactive Nador sectors remain searchable. Legacy sectors are preserved but excluded from this discovery endpoint.

`/proches` is registered before `/:id`. Discovery does not grant access to full intervention details or assign a technician. Assignment uses the separate Phase 3 endpoint below and rechecks eligibility.

The existing demonstration seed gives both technicians active missions, so they can update availability/position but correctly receive 409 when searching while busy. The isolated Phase 2 Postman runner creates a separate unassigned test account for successful search checks; it does not change those missions or create that account in your development database.

### Phase 3 API

| Route | Request body | Access and success |
| --- | --- | --- |
| `PATCH /api/interventions/:id/prise-en-charge` | `{ "radius": 10 }` | Available technician with a position and no active mission; 200 with assigned intervention |
| `PATCH /api/interventions/:id/statut` | `{ "status": "en_cours" }` or `{ "status": "terminee" }` | Assigned technician; 200 with updated intervention |
| `POST /api/interventions/:id/notes` | `{ "text": "Observation" }` | Client author or assigned technician while open; 201 with updated intervention |

Assignment requires a JSON number from 0.1 to 50 km, unlike the text query parameter on GET nearby search. It matches pending, unassigned Nador interventions inside the current technician position's radius using `$geoWithin`/`$centerSphere`. The conditional update sets technician/status and pushes one dated history entry together. Existing inactive Nador-sector reports remain treatable.

The pending-status condition prevents two technicians claiming the same record. The existing unique partial index on active `technician` values prevents one technician claiming two different active records. Duplicate-key errors and other assignment conflicts return 409. This is a conditional single-document update plus an existing index, not a new transaction or lock collection.

Status updates enforce `affectee -> en_cours -> terminee`; skipping, repeating, reversing or reopening returns 409. Unknown status values return 400. Each transition saves status/history in the same update. Completion sets `closedAt` to the history entry's date and releases the active-index slot. Availability is never automatically changed. An unavailable assignee can finish their existing mission, but must be available to accept another.

Notes accept trimmed text of 1–1000 characters; the server supplies author/date. The participant and `status != terminee` conditions are part of the note append itself, preventing a concurrent append after closure. Valid notes that win the database ordering before closure are retained. Completed notes/history remain readable by participants.

Missing/foreign records for status and notes return 404; technician-only actions requested by a client return 403; missing/invalid authentication returns 401; malformed IDs, wrong field types and extra fields return 400. A closed participant record rejects new notes with 409. No author, technician, timestamp, history or closure field is accepted from a caller.

### Phase 4 API

`GET /api/statistiques/secteurs` requires a client's Bearer token. With no filters it returns all-time statistics. To select a creation-date period:

```text
GET /api/statistiques/secteurs?startDate=2026-12-01&endDate=2026-12-31
```

Dates must be real `YYYY-MM-DD` calendar dates, supplied together. Both days are inclusive in UTC: the query uses midnight at the start and excludes midnight after the end. Invalid dates (including February 30), repeated bounds, reversed/incomplete periods and unknown query fields return 400. Missing/invalid authentication returns 401; technicians receive 403. Identity always comes from authentication, never a query field.

Each row contains `secteur` (`_id`, `code`, French `label`), `total`, `completed` and `averageResolutionMinutes`, sorted by sector code. Only the authenticated client's records in the 13 Nador sectors are counted. Inactive sectors remain included if they have matching reports. Empty results return `[]`; sectors with zero matching records are not added. Legacy records are preserved but outside this Nador statistics scope.

The MongoDB pipeline is `$match` (client, Nador sectors, creation period), `$group` (sector totals and completed counts, with `$avg` for completed durations), `$lookup` (sector names), `$project` (response fields) and `$sort`. Completed duration is `(closedAt - createdAt) / 60000`. Open reports contribute null to `$avg`, so they do not dilute the average. Without a completed duration, the result is null; a real zero-duration completion gives zero. Legacy completed records lacking dates still count as completed but do not contribute a numeric duration. A report created in the period and completed later contributes its full resolution time.

## Phase 5 frontend

Copy `frontend/.env.example` to `frontend/.env` if you need to change the API URL. Its default is `http://localhost:5000/api`. Restart Vite after changing it. `VITE_*` values are public browser configuration; do not put secrets there.

Start `npm run dev` in `backend/` and `frontend/` in two terminals, with the backend connected to a transaction-capable MongoDB. Visit the URL printed by Vite (normally `http://localhost:5173`). Use the existing seeded accounts and their current passwords; the initial demo password is `Demo123456!`. Seeding is a separate, insert-only operation and is not triggered by the frontend.

| Browser route | Purpose |
| --- | --- |
| `/login` | Real API login; redirects an authenticated user to their role's dashboard |
| `/client` | Own site/intervention counts, recent requests and Nador map |
| `/client/sites` | Own sites, markers and edit links |
| `/client/sites/new`, `/client/sites/:id/edit` | Controlled site form, active Nador sectors and map selection |
| `/client/interventions` | Own requests and server-side status filtering |
| `/client/interventions/new` | Report a breakdown on an owned site in an active sector |
| `/client/interventions/:id` | Protected summary, status, history and existing notes |
| `/technicien` | Basic technician account dashboard only |
| `/unauthorized`, unmatched addresses | Role restriction and not-found screens |

`AuthProvider` restores the session using `/auth/me`. The Axios request interceptor attaches the saved JWT; rejected sessions clear it. Route guards improve navigation while the existing backend remains responsible for authorization and ownership. The site form disables geographic edits after a report and still displays any 409 from a stale form. No backend endpoint, dependency, model or business rule was changed for Phase 5.

The interface uses simple CSS, React state/effects and Context. There is no Redux, TanStack Query, registration UI, statistics screen, mission control UI or Phase 6 work. The Nador boundaries remain illustrative; the map does not claim an official city geofence. OpenStreetMap tiles need internet access; polygons come from the local reference file.

### Frontend checks

Run `npm run lint`, `npm run build`, and `npm run test:e2e` from `frontend/`. First install the browser with `npx playwright install chromium`. If that download is unavailable, the test config accepts `PLAYWRIGHT_EXECUTABLE_PATH` or `PLAYWRIGHT_CHANNEL`; the exact working local command is in [TESTING_GUIDE.md](TESTING_GUIDE.md#phase-5-the-real-react-screens).

The 11 Playwright tests start the real existing API, seed a disposable MongoDB replica set and start Vite on unused ports. Core login/site/report tests make real HTTP requests. Dedicated error/empty/loading checks deliberately intercept browser requests. They never use the database in `backend/.env`. Test output and screenshots are ignored by Git. Vite builds successfully with a bundle-size advisory (Leaflet and shared GeoJSON are included); advanced bundle optimization is outside this basic phase.

## Backend and build checks

From `frontend/`, run `npm run lint` and `npm run build`.

From `backend/`, run `npm test`. Tests use Node's built-in test runner, start temporary real MongoDB processes on free ports, and remove their temporary data afterward. They never use the database in `.env`. Install `mongod` on PATH, or set `MONGOD_PATH` to its executable. Tests cover authentication, seed repeatability, sector/site validation, ownership, report creation, filters, details, site freezing, concurrent requests, malformed JSON and standalone configuration errors.

For saved HTTP checks, install the Postman CLI and run `npm run test:postman` from `backend/`. The script starts another isolated database/API, seeds it and executes `postman/collections/phase1` with reporting disabled. No Postman sign-in is required. Set `POSTMAN_PATH` if the executable is not on PATH. The collection contains demo credentials only and is also usable against a local seeded development server. Assignment in backend tests is fixture setup; no assignment endpoint is implemented in Phase 1.

For Phase 2, run `npm run test:postman:phase2`. To run both collections in one isolated environment, use `npm run test:postman -- phase1 phase2`. Backend `npm test` now includes the Phase 2 invalid-input, eligibility, mission-preservation and real indexed distance/projection checks. No external API or mocked distance calculation is used by the application.

For Phase 3, run `npm run test:postman:phase3`. All saved collections can run with `npm run test:postman -- phase1 phase2 phase3`. The Phase 3 runner creates its own unassigned `lifecycle@geoassist.test` technician in its temporary database; the normal seed is unchanged. `npm test` includes five focused lifecycle unit tests (mocked model calls) and real HTTP/database tests for assignment races, duplicate transitions, concurrent notes and closure races. All test cleanup is confined to disposable test databases.

For Phase 4, run `npm run test:postman:phase4`; it checks the actual seeded statistics example. Run all four collections with `npm run test:postman -- phase1 phase2 phase3 phase4`. `npm test` includes real-database checks for the 3/2/60 example, client isolation, inclusive date boundaries, inactive sectors, null/zero averages, invalid periods, seed preservation and radius filtering on the complete seed. Seed verification uses isolated databases; it does not apply the new fixtures to your configured development database automatically.

See [PROGRESS.md](PROGRESS.md) for audit findings and the actual verification results.

For step-by-step endpoint practice, read [TESTING_GUIDE.md](TESTING_GUIDE.md). For beginner explanations of the architecture and code, read [CODE_EXPLAINED.md](CODE_EXPLAINED.md). Both guides will grow with each authorized phase.

Local environment files, dependencies, and build output are excluded from Git. Commit only placeholder values in environment examples.
