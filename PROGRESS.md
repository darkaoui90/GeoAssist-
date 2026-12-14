# GeoAssist progress

## Phase 1 — audit and client interventions (2026-12-14)

### Scope and audit
- Preserve the existing CommonJS routes/controllers/services/models architecture and pre-existing uncommitted changes.
- Read the reference repository's structure and package manifest; implement independently.
- Retrieved the official cahier des charges through its text export after the web reader failed. Phase 1 follows US01–US06 and the participant access rules.
- Existing authentication, seed, sector/site services and GeoJSON models were present at audit time; verification is recorded below.
- Found a check-then-save race in site updates; intervention creation and site updates must write the same site in a transaction.
- Found the Jest test command has no installed runner/tests, the environment example lacks JWT_SECRET, and README incorrectly describes the existing seed as a placeholder.
- Found login without a JSON body can throw, and malformed signed JWT user IDs need explicit rejection.

### Agreed API contract before implementation
- `POST /api/interventions`: client only; JSON `{ title, description, site }`; nonblank strings and a valid site ObjectId required. Reject extra fields, including client/status/location/history overrides. Return 201 with the intervention.
- Use authenticated client, owned site, active site sector, copied sector/GeoJSON, initial `a_prendre_en_charge` status and one dated creation history entry.
- `GET /api/interventions`: clients see their own records; technicians see their assigned records. Optional `status` and `secteur` filters combine with the access scope. Return 200 with an array, newest first.
- `GET /api/interventions/:id`: author or assigned technician only; include site information, sector, notes and history. No private user fields are populated.
- Error JSON is `{ message }`: 400 invalid inputs/filters or inactive sector; 401 missing/invalid authentication; 403 wrong role or foreign site; 404 missing resource or inaccessible intervention; 409 forbidden site sector/location changes.
- Site name/address remain editable. Once any intervention exists, actual sector/location changes return 409, including concurrent requests. Existing interventions in inactive sectors remain readable.
- Atomic creation/site updates require MongoDB replica-set or sharded deployment. A standalone server must return a clear configuration error rather than use unsafe writes.

### Implementation and verification
- Completed `POST /api/interventions`, `GET /api/interventions` and `GET /api/interventions/:id` with the contract above.
- Added intervention controller/service/routes; reused authentication/role middleware. Detail queries include the participant restriction, so foreign and missing interventions both return 404.
- Added shared ID/text/field validation. Client, status, position and journal overrides are rejected.
- Added `siteTransaction.js`: both report creation and site edits increment the same site's `__v` inside a transaction. Conflicting transactions retry against committed data. Site edits query intervention existence in the same session; failed operations roll back. Added an intervention `site` index for this check.
- Corrected missing login-body handling, invalid JWT identities and parser-error handling (malformed JSON now returns a safe message).
- Exported the existing Express app for tests while keeping normal `node server.js` startup. Replaced the unconfigured Jest command with Node's built-in test runner; no dependencies were added.
- Added JWT configuration example, MongoDB replica-set setup, endpoint documentation and simple code explanations to README.
- Preserved the pre-existing sector/site work. No frontend code changes, commits or GitHub pushes were performed.

### Actual checks run

All results below are local, against the real Express app and isolated real MongoDB processes. They are not mocked or production checks. Test databases used temporary directories and free ports; development data was not used.

| Check | Result |
| --- | --- |
| `cd backend; npm test` (final run) | Exit 0; 12 test groups passed, 0 failed/skipped; about 10.3 seconds |
| Authentication and seed | Real seed run twice; 4 users/3 sectors, password hashing, normalized login, password exclusion, invalid/expired/missing/deleted-user tokens |
| Existing sector/site APIs | Role restrictions, active filters, GeoJSON validation, owner isolation, edits before reporting |
| Intervention APIs | Required fields, trusted copies, creation timestamps/history, role/ownership, detail protection, combined filters, inactive-sector read access, invalid IDs/query values |
| Site freeze and concurrency | Name/address and unchanged-position updates allowed; actual sector/location changes blocked; 12 rounds of 2 simultaneous reports plus 1 site edit, checking stored snapshots after each round |
| Failure handling | Failed creation leaves no intervention or site version change; malformed JSON returns 400; standalone MongoDB returns 503 with no partial changes |
| `cd backend; npm run test:postman` | Exit 0; 9 real HTTP requests, 12 assertions, 0 failures |
| `postman collection lint postman/collections/phase1` | Exit 0; 9 requests scanned, 0 errors/warnings |
| `cd frontend; npm run lint` | Passed |
| `cd frontend; npm run build` | Passed |
| `git diff --check` | Passed for tracked changes; final whitespace review also covers new backend files |

The first 11-group backend run passed. Adding the standalone test exposed a MongoDB driver wrapper around error code 20; the handler was corrected to recognize `originalError.code` as well. The final 12-group run passed without Mongoose deprecation warnings.

Postman CLI 1.74.0 does not support `postman status`. Local requests/lint worked without signing in; organization-wide consumer discovery and cloud run recording were unavailable and are not claimed. `postman init --json` created an empty workspace binding that failed workspace lint; that unused binding and generated skill scaffolding were removed. The saved collection runs directly with cloud reporting disabled. No external API contract was published.

### Runtime requirement and remaining scope

- Site edits/report creation require a replica set (Atlas or local). The local setup is documented in README; the existing `.env` and MongoDB deployment were not modified. A new local replica set does not automatically copy existing development data.
- At initial Phase 1 completion, only the account/sector seed was in scope. The later Nador update below adds the requested localized demonstration sites/interventions and a boundary preview. Lifecycle unit tests remain later work.
- Later endpoints (assignment, nearby search, transitions, notes, statistics) and product workflow screens remain out of scope.

Suggested commit: `feat(interventions): add client reports and protect site snapshots`

## Phase 1 follow-up: beginner guides and verification (2026-12-14)

- Created [TESTING_GUIDE.md](TESTING_GUIDE.md): automatic checks, local database/API setup, manual Postman requests, expected success/error responses, ownership checks, filters, site freeze and troubleshooting.
- Created [CODE_EXPLAINED.md](CODE_EXPLAINED.md): MERN, folder responsibilities, models, authentication, report creation, access filters, transactions, error handling, tests and defense practice.
- Keep both guides updated after every future authorized phase, preserving earlier explanations and adding new setup, requests, business rules and test evidence. Do not start a later phase without authorization.
- Reran `npm test` from backend: exit 0, 12 groups passed, 0 failed/skipped; about 9.5 seconds.
- Reran `npm run test:postman` from backend: exit 0, 9 requests and 12 assertions passed.
- Reran frontend `npm run lint` and `npm run build`: both passed.
- Whole-project completion estimate: approximately 35% (rough range 30-40%), using the visible weighted rubric in CODE_EXPLAINED.md. This is a planning estimate, not test coverage or an official grade. React is still a scaffold; external defense deliverables are unverified.
- Only documentation changed in this follow-up. No later feature, database reconfiguration, commit or push was performed. Manual guide steps are instructions for the user; the verification claims refer to the automated runs above.

Sources: [reference repository](https://github.com/aymanezariouh/GeoAssist), [official cahier des charges](https://docs.google.com/document/d/1LETilsaG4AYUBOfihiW8ZG3arI61GXI0/edit), [MongoDB transactions](https://www.mongodb.com/docs/manual/core/transactions/).

## Phase 1 geographical update: Nador only (2026-12-14)

### Reference and implementation

- Copied the user's GeoJSON unchanged into `data/nador-sectors.geojson`. Original and copy SHA-256 both equal `5196cd82da88b794d7ccc912b41689db29188b2b2970d4bb496974efdb1450d9`.
- Preserved all 13 supplied codes, French/Arabic names, polygons, metadata and source references. These boundaries are illustrative and unverified; no city-wide boundary was supplied or invented.
- Added `backend/seed/nadorData.js` to read the shared file and convert supplied representative positions into GeoJSON Points.
- Updated the seed: in an empty database, 4 users, 13 sectors, 6 sites and 10 interventions across all four statuses. New demo technician positions and sites use supplied Nador points; intervention snapshots copy their sites. Histories and dates agree with fixture statuses.
- Seed inserts use `$setOnInsert`, stable demo IDs and disabled automatic timestamp updates. Existing names, passwords, statuses, activation settings and timestamps are preserved. Inactive sectors and occupied technicians can cause new fixtures to be skipped.
- Seed-created interventions use the same site transaction as the API so fixture creation cannot bypass concurrent site-edit protection. Seed now requires transaction-capable MongoDB.
- Legacy records are left intact. No development database seed, cleanup, deactivation, relocation or migration was executed. Old sectors can remain visible in an existing database; they need a separately authorized migration/cleanup. Demo requests explicitly choose Nador codes.
- Added `NadorMap.jsx`: shared polygons, Nador Centre-ville map center, OpenStreetMap basemap, French/Arabic sector tooltips/list, illustrative-boundary notice and responsive height. This is a reference preview above the retained starter screen, not Phase 2 or a finished product workflow.
- Updated Postman examples, valid geographic test fixtures, README and both beginner guides to Nador. Added `AGENTS.md` to retain the geographical constraint for future sessions.
- The polygons are visualization data, not a new official/hard API geofence. Point schemas remain Point schemas with valid longitude/latitude checks.

### Verification actually run

- `npm test` from backend: final run exit 0, 14 test groups passed, 0 failed/skipped; about 11.3 seconds. Includes polygon/ring validation, interior representative points, Nador demo counts/snapshots/history and a seed preservation check after user edits, inactive-sector changes and adding legacy data in a temporary database.
- `npm run test:postman`: 9 requests, 12 assertions, 0 failures against an isolated real API/database. Final selection explicitly targets `NDR-AREA-001` rather than a legacy sector.
- Frontend `npm run lint` and `npm run build`: passed after the final map zoom change.
- Browser check in Brave: Nador basemap tiles and polygons rendered, all 13 code/name entries appeared, zoom worked and the Atalayoun tooltip displayed French/Arabic names and code. Reloaded the final preview and closed the temporary tab. The in-app browser host was unavailable, so the existing native browser was used.
- Source/copy hashes matched. No dependencies were added. No automatic push or commit.

The working overall completion estimate is now approximately 40% (rough range 35-45%), using the updated weighted rubric in CODE_EXPLAINED.md. This small increase reflects the verified demo dataset and boundary preview; technician and product UI workflows remain missing. Phase 2 has not started.

Suggested commit for this update: `feat(geography): use Nador sectors and preserve existing seed data`

## Phase 2 — technician geolocation and nearby search (2026-12-14)

### Contract before implementation

- Phase 1 baseline rerun: all 14 test groups passed against isolated real MongoDB before Phase 2 edits.
- Technician routes require authentication and role `technicien`; missing/invalid authentication returns 401 and clients receive 403.
- `PATCH /api/techniciens/me/disponibilite`: JSON `{ "available": true }` or false only; reject other fields/types with 400. Update the authenticated technician only; return 200 `{ available }`. Availability starts false. Never change an intervention when availability changes.
- `PATCH /api/techniciens/me/position`: JSON `{ "location": { "type": "Point", "coordinates": [longitude, latitude] } }`. Reuse strict site GeoJSON validation. Save the point and server-generated `positionUpdatedAt` in one update; return 200 `{ location, positionUpdatedAt }`. Reject identity/timestamp overrides and invalid points with 400.
- `GET /api/interventions/proches?radius=10`: technician only; require one decimal radius from 0.1 to 50 km inclusive. Invalid/missing radius returns 400. Unavailable, missing-position or busy technicians return 409. Active mission means `affectee` or `en_cours`.
- Nearby search uses `$geoNear` first, `location`'s existing `2dsphere` index, spherical distance and km-to-meter conversion. Search unassigned `a_prendre_en_charge` records in the 13 reference Nador sectors; return at most five nearest results.
- Each result contains only `{ _id, title, siteName, secteur: { _id, code, label }, distanceKm }`. No client identity, address, coordinates, notes or history. Empty searches return 200 `[]`. Inactive Nador sectors' existing interventions remain searchable.
- Register `/proches` before `/:id`; discovery does not grant full-detail access or assign a mission. Phase 3 must recheck eligibility when assignment is implemented.
- Implement/test availability, then position, then nearby search. No Phase 3 work, seed resets or development-data changes.

### Completed implementation

- Added `technicienRoutes.js`, `technicienController.js` and `technicienService.js`. Routes reuse authentication and technician-role middleware. `updateAvailability` accepts only a boolean; `updatePosition` stores the sanitized Point and server date in one atomic `$set`. Both updates use the authenticated user and leave missions unchanged.
- Moved the existing `validateLocation` function into `utils/validation.js`. Sites and technicians share it; no site-validation rule was removed.
- Added `getNearbyInterventions` to the existing intervention service/controller. `/proches` is registered before `/:id`, with technician-only authorization.
- The pipeline starts with `$geoNear`, explicitly selects the indexed `location` field, uses spherical distances, converts km to meters, filters unassigned pending records in the 13 Nador sectors, limits the nearest results to five, looks up site/sector names and projects only allowed fields with distance in km.
- Added `config/nador.js` for shared backend reference loading; the seed helper reuses it without changing demo identities or coordinates. Historical inactive Nador-sector reports stay searchable. Legacy data remains intact and is excluded from discovery.
- Added nine Phase 2 test groups and a saved Phase 2 collection. The Postman runner supports either phase or both. Its extra unassigned technician is a temporary test fixture; no development account or seed mission was changed.
- Updated README, TESTING_GUIDE.md and CODE_EXPLAINED.md with bodies, response fields, prerequisites, failure examples, changed-file responsibilities and simple GeoJSON/2dsphere/$geoNear explanations.

### Actual verification, in task order

| Check | Observed result |
| --- | --- |
| Phase 1 baseline `npm test`, before Phase 2 edits | Exit 0; all 14 groups passed |
| After Task 1: `node --test tests/phase2.test.js` | Exit 0; 3 availability groups passed before implementing position |
| After Task 2: same command | Exit 0; 6 availability/position groups passed before implementing nearby search |
| After Task 3: same command | Exit 0; all 9 Phase 2 groups passed |
| Final backend `npm test` | Exit 0; 23 groups passed, 0 failed/skipped; about 13.3 seconds |
| `npm run test:postman:phase2` | Exit 0; 19 requests, 23 assertions, 0 failures |
| Final `npm run test:postman -- phase1 phase2` | Exit 0; Phase 1: 9 requests/12 assertions; Phase 2: 19 requests/23 assertions; combined 28 requests/35 assertions, 0 failures |
| `postman collection lint postman/collections/phase2` | Exit 0; 19 requests, 0 errors/warnings |
| Frontend `npm run lint` and `npm run build` | Both passed; no frontend code changes in this phase |
| Backend JavaScript syntax/whitespace and documentation JSON/link/fence checks | Passed |
| `git diff --check` | Passed |
| Nador reference SHA-256 | Unchanged: `5196cd82da88b794d7ccc912b41689db29188b2b2970d4bb496974efdb1450d9` |

All API evidence is from real HTTP requests and real isolated MongoDB processes, not mocks or a production database. Development data and `.env` were not used as test targets.

Coverage includes strict booleans, invalid/missing/extra fields, invalid geometry/count/types/ranges, forged user/date fields, authentication/role restrictions, point/date persistence, updates while busy, unchanged mission documents/history, invalid/missing/repeated radius values, both radius endpoints, unavailable/missing-position/busy technicians, completed missions, empty results and full-detail protection after discovery.

The actual indexed distance test inserts open reports at all 13 supplied Nador representative points in reverse distance order. It compares IDs, distances and ordering to an independent spherical formula for radii 0.1, 0.5, 1, 2, 10 and 50 km, checks the five-result cap and exact output keys, and verifies that assigned/non-pending/legacy-sector records are absent. A small tolerance accounts for Earth-radius constants.

The first saved Phase 2 collection run failed because of a missing brace in its base-URL placeholder. That typo was corrected; the standalone Phase 2 run and the final combined run both passed. The failure was in the saved request URLs, not a bypassed assertion or a hidden endpoint failure.

### Limits and next phase boundary

- The original demonstration seed intentionally leaves both technicians busy. Availability/position updates still work, while their nearby search returns 409. Successful searches were verified with an isolated unassigned test account. Existing missions were not deleted to obtain passing results.
- Search checks current prerequisites but does not reserve a report. A later assignment endpoint must recheck eligibility and handle simultaneous claims. Assignment, lifecycle transitions, note creation, statistics and product workflow screens remain unimplemented; Phase 3 was not started.
- No schema change, migration, dependency installation, commit, push or external publication was performed. The Postman CLI remains usable for local checks without sign-in; no cloud run-recording claim is made.
- Working overall completion estimate: approximately 50% (rough range 45-55%), using the updated rubric in CODE_EXPLAINED.md. This is a planning estimate, not coverage or a defense grade.

Suggested commit: `feat(technicians): add availability, position and nearby search`

Technical reference: [MongoDB $geoNear](https://www.mongodb.com/docs/manual/reference/operator/aggregation/geonear/).

## Git publication requested by the user (2026-12-14)

- Explicitly authorized creating a branch and pushing the completed work in suitable commit groups. This authorization applies to this publication; future pushes still need user instruction.
- Branch: `feat/nador-phase-1-2`, based on `chore/initial-project-setup`.
- Destination: the existing `origin`, `https://github.com/darkaoui90/GeoAssist-.git`.
- Commit groups: Nador reference/map; protected backend APIs; non-destructive demonstration seed; automated/Postman checks; beginner documentation and progress.
- The latest verification before publication is recorded in Phase 2 above: 23 backend groups, 28 Postman requests/35 assertions, frontend lint/build, syntax and documentation checks passed. No implementation changes were made for publication.
- Local environment files, dependencies, temporary databases and build output are excluded. No merge or Phase 3 work is requested.
- Added a narrow `.gitattributes` rule to preserve the supplied GeoJSON bytes/checksum across Windows and other Git checkouts.
