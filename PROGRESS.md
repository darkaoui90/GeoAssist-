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

## Phase 3 — assignment, lifecycle, notes and history (2026-12-14)

### Contract before implementation

- Reran Phase 1/2 baseline: 23 backend test groups passed before Phase 3 changes. Preserve existing Nador reference, seed, architecture and prior APIs.
- `PATCH /api/interventions/:id/prise-en-charge`: technician only; body `{ "radius": 10 }`, a required finite JSON number from 0.1 to 50 km. Recheck availability, saved position, no active mission, Nador sector and target proximity. An atomic conditional update matches unassigned `a_prendre_en_charge`, sets technician/status and pushes one dated history entry. Existing partial unique index prevents two active missions per technician. Assignment conflicts/out-of-range/ineligible state return 409; invalid input 400; absent target 404.
- `PATCH /api/interventions/:id/statut`: assigned technician only; body `{ "status": "en_cours" }` or `terminee`. Conditional updates enforce `affectee -> en_cours -> terminee`; set status/history together and set `closedAt` on completion. Known but invalid transitions return 409, unknown/non-string status 400, missing or foreign intervention 404. Availability is never changed; finishing releases the unique active-mission slot.
- `POST /api/interventions/:id/notes`: client author or assigned technician only; body `{ "text": "..." }`, trimmed length 1–1000. Atomic update checks participant and non-completed status while appending the server-authored/date-stamped note; returns 201 with the updated intervention. Closed participant records return 409, missing/foreign records 404. Never trust author/date/identity fields from the caller.
- Reads remain available after completion to participants. Closure and note append use conditions on the same document, so a note cannot commit after closure has won the race.
- Malformed IDs/extra fields return 400, missing/invalid authentication 401, client access to technician-only routes 403. No Phase 4 work, database cleanup, commit or push is authorized in this phase.
- Implement and test assignment first, status transitions second, and notes third. Add real HTTP/database concurrency tests and the brief's minimum lifecycle unit checks.

### Completed implementation

- Added `acceptIntervention`, `updateInterventionStatus` and `addInterventionNote` to the existing intervention service, with matching controller handlers and routes. No new architecture, transaction, schema, index or dependency was needed.
- Assignment checks input/current technician eligibility, then matches target ID, pending/unassigned state, Nador sector and `$geoWithin`/`$centerSphere` proximity inside one `findOneAndUpdate`. It sets technician/status and pushes one history entry together. Existing unique-index errors map to 409.
- Lifecycle updates match the assigned technician and required previous status. Start/finish each append history in the same update; finish also sets `closedAt` to that history entry's date. Completion automatically leaves the active partial index, making the slot available again. User availability is untouched.
- Notes reuse the existing author/assignee access filter and require non-completed status in the append's condition. `$push` preserves other concurrent appends. Closed notes/history remain readable by participants; forged author/date/other fields are rejected.
- Shared `checkTechnicianEligibility` now lives in `technicienService.js`, shared numeric `validateRadius` in `validation.js`, and `getNadorSectorIds` inside the intervention service removes repeated lookup code. Phase 2 search retains its existing public contract and `$geoNear` pipeline.
- Added 17 Phase 3 real HTTP/database test groups and five focused unit tests. Added a 30-request saved collection plus a `test:postman:phase3` command. The runner's unassigned lifecycle account exists only in its temporary test database.
- Updated README and both beginner guides with endpoint bodies, permissions, manual demo-mission completion steps, function/file explanations and simple descriptions of atomic writes/concurrency.

### Actual verification in task order

| Check | Observed result |
| --- | --- |
| Baseline `npm test` before Phase 3 changes | Exit 0; all 23 existing groups passed |
| After Task 1: `node --test tests/phase3.test.js` | Exit 0; 7 assignment groups passed before lifecycle implementation |
| After Task 2: same command | Exit 0; 12 assignment/lifecycle groups passed before notes implementation |
| After Task 3: same command | Exit 0; all 17 Phase 3 integration groups passed |
| `node --test tests/phase3.unit.test.js` | Exit 0; 5 unit groups passed |
| Final backend `npm test` | Exit 0; 45 groups passed, 0 failed/skipped; about 22.1 seconds |
| `npm run test:postman:phase3` | Exit 0; 30 requests, 38 assertions, 0 failures |
| Final `npm run test:postman -- phase1 phase2 phase3` | Exit 0; 58 requests, 73 assertions combined, 0 failures (Phase 1: 9/12; Phase 2: 19/23; Phase 3: 30/38) |
| `postman collection lint postman/collections/phase3` | Exit 0; 30 requests scanned, 0 errors/warnings |
| Frontend `npm run lint` and `npm run build` | Both passed; no frontend code changes |
| Backend JavaScript syntax/whitespace; documentation JSON examples, links and fences | Passed |
| `git diff --check` | Passed |
| Nador reference SHA-256 | Unchanged: `5196cd82da88b794d7ccc912b41689db29188b2b2970d4bb496974efdb1450d9` |

The 45 groups comprise 39 real HTTP/database groups, one geographical-reference check and five focused unit groups with mocked model calls. All HTTP/database tests and Postman runs target isolated real MongoDB processes and local Express servers; no development database was reset, seeded or used as a test target.

### What was exercised

- Valid nearby assignment with authenticated actor/date; invalid IDs, fields/radii and roles; unavailable, missing-position and busy technicians; rechecking eligibility after discovery; out-of-radius targets; both radius endpoints; Nador scope and inactive existing sector records.
- Ten rounds of two technicians claiming the same request: exactly one 200, one 409 and one assignment history entry.
- Ten rounds of one technician claiming two requests: exactly one succeeds; the losing document stays pending/unassigned with creation history only.
- Direct conflicting database update confirms the actual partial unique index rejects a second active mission with code 11000 and rolls back that update's history/status changes.
- Correct start/finish progression and closure date; skipped, repeated, reversed and reopened transitions; assignee-only access; finishing while unavailable; unchanged availability and accepting a next mission after completion.
- Ten duplicate-start/duplicate-closure rounds: each transition appears once in stored history.
- Client/assignee notes through open states, trimmed 1–1000 length, server author/date, metadata overrides, foreign users and invalid authentication; journal access after closure.
- Twenty simultaneous participant note appends: all 20 retained. Twenty rounds of notes racing against closure: a pre-closure winner is retained; append attempts after closure always return 409 and leave the document unchanged.
- Unit checks satisfy the brief's required assignment preparation, unavailable/busy rejection and completion-before-start cases, plus duplicate-index conflict conversion.

### Scope and remaining work

- Nador reference, sector codes/names, seed records and Phase 1/2 behavior are preserved. No migrations, development-data cleanup, commits, pushes or repository setting changes were performed for Phase 3.
- Existing seeded active missions can now be completed through the normal API to free their technicians; the automatic checks do not delete seed missions in the development database.
- Statistics, product workflow screens and final acceptance/defense deliverables remain. Phase 4 was not started.
- Working overall completion estimate: approximately 60% (rough range 55-65%), using the existing weighted rubric in CODE_EXPLAINED.md; a planning estimate, not coverage or a defense grade.

Suggested commit: `feat(interventions): add atomic assignment lifecycle and notes`

References: [MongoDB atomic updates](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/), [MongoDB $centerSphere](https://www.mongodb.com/docs/manual/reference/operator/query/centersphere/).

## Phase 3 publication requested by the user (2026-12-14)

- Explicitly authorized publishing the tested Phase 3 work on a new branch and merging it into `main` on `origin` (`darkaoui90/GeoAssist-`).
- Feature branch: `feat/phase-3-intervention-lifecycle`, based on `main`.
- Commit groups: atomic assignment/lifecycle/notes implementation; automated and saved HTTP checks; beginner guides and progress.
- Verification evidence is recorded above: 45 automated groups, 58 saved HTTP requests/73 assertions, frontend lint/build, syntax and documentation checks passed. Implementation is unchanged during publication.
- Publication excludes local environment files, dependencies, temporary databases and generated build output. No Phase 4 implementation or branch deletion is authorized or performed.

## Phase 4 — client statistics and complete Nador seed (2026-12-14)

### Contract before implementation

- Phase 1–3 baseline rerun: all 45 existing automated groups passed before Phase 4 changes.
- `GET /api/statistiques/secteurs`: authenticated clients only. Scope by `req.user._id` and the 13 Nador reference sectors; inactive Nador sectors with matching interventions remain included. Return 200 with an array; no matching records returns `[]`.
- Optional `startDate` and `endDate` must be supplied together as real calendar dates in `YYYY-MM-DD`. Both calendar days are inclusive in UTC; match creation dates using `>= start midnight` and `< midnight after end`. No period means all creation dates. Missing one bound, invalid/repeated dates, reversed period or unknown query fields return 400.
- Each row is `{ secteur: { _id, code, label }, total, completed, averageResolutionMinutes }`, ordered by sector code. Average only `terminee` records' `(closedAt - createdAt) / 60000`; non-completed records contribute null to `$avg`. No completed durations means null, not zero. Completed counts follow the status; legacy completed records lacking dates do not contribute a numeric duration.
- Use MongoDB `$match`, `$group` with `$avg`, sector `$lookup`, `$project` and a simple deterministic `$sort`. No JavaScript counting/averaging or client identity accepted from query parameters.
- Inspect existing seed before edits: it already supplies 4 users, 13 sectors, 6 sites and 10 interventions across all four statuses. Preserve these stable IDs/records and non-destructive reruns. Add a dedicated Nador statistics example: a seventh site and three additional reports in one sector for the same client (30-minute completion, 90-minute completion, one open), making totals 3/2/60 in a clean demo database.
- Keep all positions from supplied Nador representative points, include nearby/distant pending reports, improve fictional descriptions and history coherence for new records, and never overwrite/deactivate/delete existing data. Explain each pipeline stage and update both beginner guides. No Phase 5, commit or push is authorized in this phase.

### Completed implementation

- Added `statistiqueRoutes.js`, `statistiqueController.js` and `statistiqueService.js`, mounted at `/api/statistiques`. Authentication and client-role middleware are reused; the client ID comes from the authenticated user.
- `parsePeriodDate` strictly validates real `YYYY-MM-DD` dates. The service requires both bounds together, rejects unknown/repeated/invalid filters, uses inclusive UTC calendar days and filters `createdAt`. Without a period it returns all-time results.
- Statistics use MongoDB `$match`, `$group` with `$sum`/`$avg`/`$cond`, sector `$lookup`, `$project` and `$sort`. Completed durations are `(closedAt - createdAt) / 60000`; open records contribute null, not zero. Inactive Nador sectors with records are included; legacy-sector data is preserved but outside this statistics scope.
- Moved the existing Nador-sector ID lookup into `secteurService.js` and reused it from intervention/statistics services. No Phase 2/3 public contract, model, index or dependency changed.
- Inspected the original seed before extending it. Original IDs 101–106 and 201–210 remain stable. New site 107 and reports 211–213 add the dedicated client-1 `NDR-AREA-008` example: two completions lasting 30/90 minutes and one open report. Fresh totals are 4 users, 13 sectors, 7 sites and 13 interventions, exceeding all required minima and retaining all four statuses.
- Added private `insertDemoIntervention` to share existing safe fixture insertion/history/snapshot logic. New fixtures have fictional maintenance descriptions, coherent dates and resolution notes; active fixtures are recent and older completed fixtures remain available for demonstrations. All positions use supplied Nador representative Points.
- Seed reruns still use insert-only behavior with preserved timestamps. Existing names, notes, statuses, passwords, inactive-sector flags and historical dates are not reset. Actual collection totals are printed. Missing fixtures in inactive sectors or conflicting active assignments can still be skipped to preserve existing business state.
- Updated fresh-seed expectations in Phase 1 tests, added eight Phase 4 real HTTP/database groups, and saved a 15-request Phase 4 collection plus its runner command. README and both beginner guides explain each aggregation stage, period semantics, seed upgrade behavior and manual checks.

### Actual verification in order

| Check | Observed result |
| --- | --- |
| Phase 1–3 baseline `npm test` | Exit 0; all 45 existing groups passed before Phase 4 edits |
| Task 1 `node --test tests/phase4.test.js` before seed changes | Exit 0; 7 statistics groups passed |
| After Task 2: same command | Exit 0; all 8 statistics/seed groups passed |
| Final backend `npm test`, including the explicit upgrade-preservation scenario | Exit 0; 53 groups passed, 0 failed/skipped; about 26.2 seconds |
| `npm run test:postman:phase4` | Exit 0; 15 requests, 20 assertions, 0 failures |
| Final `npm run test:postman -- phase1 phase2 phase3 phase4` | Exit 0; 73 requests, 93 assertions combined, 0 failures (9/12, 19/23, 30/38, 15/20 per phase) |
| `postman collection lint postman/collections/phase4` | Exit 0; 15 requests scanned, 0 errors/warnings |
| Frontend `npm run lint` and `npm run build` | Both passed; no frontend code changes |
| Backend JavaScript syntax/whitespace; documentation examples, links and fences | Passed |
| `git diff --check` | Passed |
| Nador reference SHA-256 | Unchanged: `5196cd82da88b794d7ccc912b41689db29188b2b2970d4bb496974efdb1450d9` |

The 53 groups comprise 47 HTTP/database groups, one geographical-reference check and five focused lifecycle unit groups with mocked model calls. All HTTP/database and Postman verification uses actual Express/MongoDB in disposable environments. The configured development database and `.env` were not seeded, reset or used as test targets.

### Cases exercised

- Required 30-minute + 90-minute + open example produces total 3/completed 2/average 60; another client's records cannot change the result.
- Inclusive start/end UTC day boundaries, following-day exclusion and creation-date filtering even when closure is on another day; optional all-time period.
- Separate sector grouping/order, inactive-sector inclusion, legacy-sector exclusion and exact public response shape.
- Null averages for open-only data, true zero-duration averages, ignoring missing completed durations, and not counting inconsistent open-record closure metadata as completed.
- Missing/invalid authentication, technician-role rejection, client-ID override rejection, unknown/repeated/incomplete/reversed filters, impossible dates and valid/invalid leap days.
- Empty datasets/periods return `[]` without adding zero-filled sector rows.
- Complete seed counts, all four statuses, source Point placement/copies, chronological histories and the seeded 3/2/60 example through HTTP.
- Real seeded proximity demonstration: eligible Centre-ville technician gets one pending report at 0.1 km and five at 10 km, including farther Nador points.
- Simulated upgrade from original six-site/ten-report data adds the new fixtures while preserving original edited site names and notes/dates. Another rerun preserves an edited statistics-site name, inactive sector and all existing values/timestamps; inactive statistics remain readable.

### Scope and remaining work

- Seed completion was verified in isolated databases. To add missing fixtures to the configured development database, run `npm run seed` there with a transaction-capable MongoDB URI; this phase did not apply that command to development data or change database deployment settings.
- No existing data was deleted, relocated, deactivated or overwritten in the configured development database. The source GeoJSON, sector codes/names, architecture and working earlier features are preserved.
- Product React workflow screens, their integration checks, final acceptance and defense deliverables remain. Phase 5 was not started. No commit, push or GitHub setting change was performed for Phase 4.
- Working overall completion estimate: approximately 65% (rough range 60–70%), using the existing rubric in CODE_EXPLAINED.md; a planning estimate, not coverage or a defense grade.

Suggested commit: `feat(statistics): add client sector metrics and complete Nador seed`

References: [MongoDB $avg](https://www.mongodb.com/docs/manual/reference/operator/aggregation/avg/), [MongoDB date subtraction](https://www.mongodb.com/docs/manual/reference/operator/aggregation/subtract/).

### Phase 4 publication authorization (2026-12-14)

- After reviewing the passing test results above, the user explicitly requested pushing Phase 4 to GitHub and merging it into `main`.
- Publication branch: `feat/phase-4-statistics-seed`; destination: `origin/main` in `darkaoui90/GeoAssist-`.
- Changes are grouped into statistics, seed, tests and documentation commits. The tested implementation is unchanged; the publication check also passed `git diff --check`.
- This authorization covers Phase 4 publication only. Phase 5 has not started, and the development database remains untouched.

## Phase 5 — basic React frontend (2026-12-14)

### Scope and baseline

- Read the progress/rules and existing frontend, models, services and route contracts. The user explicitly authorized Phase 5 and asked to stop before Phase 6.
- Reran `cd backend; npm test` before frontend changes: exit 0, 53 groups passed, 0 failed/skipped, about 24.7 seconds. This includes the real lifecycle/concurrency, ownership, seed and statistics checks from previous phases.
- Kept every backend file and public API unchanged. Axios, React Router and React Leaflet were already installed; no new production dependency was needed.
- Added only the requested frontend workflow scope: authentication, role routes/layout, client sites, reporting/list/filter/details/history, a basic technician dashboard, reusable Nador maps and responsive CSS. No full technician controls, statistics screen, note-writing form or Phase 6 work.

### Completed implementation

- Organized the frontend into `components/`, `pages/`, `layouts/`, `context/`, `services/` and `hooks/`. Replaced the Vite demonstration screen with the application; retained the existing React/Vite setup and source geography.
- `services/api.js`: shared Axios base URL (`VITE_API_URL`, default `http://localhost:5000/api`), timeout, JWT request interceptor, protected-request 401 event and safe server/network error text.
- `AuthProvider` and `useAuth`: real login, current user, initial session restoration via `/auth/me`, loading/error state and logout. Store only the returned JWT in localStorage. The frontend does not accept a client-selected role or user ID.
- `ProtectedRoute` waits for session restoration, redirects unauthenticated users to Login and wrong-role users to Unauthorized. BrowserRouter/Routes/Route select pages; AppLayout uses Outlet for shared sidebar/header/footer and logout. Login redirects to the correct role dashboard. Missing paths get a 404 screen.
- Client Overview loads real owned sites/reports for counts, recent rows and markers. The technician dashboard shows the authenticated account and deliberately offers no advanced controls.
- Sites: list/map, create and edit forms, active sectors restricted to the reference's 13 Nador codes, required input/coordinate validation, map click selection and server error/success feedback. Existing inactive sectors stay visible on their saved site. Lookup comes from the existing list endpoints because no single-site GET endpoint exists.
- Site locking: derive the displayed lock from owned interventions, disable sector/position/map edits after the first report, and send only name/address for locked sites. The existing backend transaction remains authoritative for stale/concurrent forms; a real 409 is displayed and no conflicting position is saved. `loadedFor` avoids showing another route's form values before loading finishes.
- Reports: select an owned site in an active sector, submit only title/description/site ID, list the authenticated client's records, filter all four statuses on the server, display protected details/status/dates/history and read existing notes after completion. The server supplies trusted owner/position/sector/status/dates/history.
- Map: reuse unchanged `data/nador-sectors.geojson` via `services/nador.js`; draw all 13 polygons with existing French/Arabic names and codes; center on Nador; show blue saved-site circles and an orange selected point. Map click returns `[longitude, latitude]`, while Leaflet rendering uses `[latitude, longitude]`. Boundaries remain explicitly illustrative, with no claimed official city geofence.
- Reused Feedback, StatusBadge and InterventionTable components. Used controlled useState forms, useEffect reads with cleanup to ignore stale responses, Context for authentication and simple CSS. Tables scroll inside their cards on phones, with a swipe hint.
- Added Playwright only as a development testing dependency, its config, an `npm run test:e2e` command, Node test globals in ESLint and ignored test output folders. The test fixture seeds/starts the real API and a temporary MongoDB replica set plus Vite on unused ports; no configured development database is used.
- Updated root/frontend READMEs and both beginner guides with the exact files/functions, actual-code React examples, startup/browser-test instructions and manual defense checks.

### Actual verification

| Check | Observed result |
| --- | --- |
| Backend baseline `npm test` | Exit 0; 53 groups passed, 0 failed/skipped, about 24.7 seconds |
| Authentication/layout increment | Lint/build passed; 3 real-browser scenarios exercised before site work; the initial Edge runner cleanup issue was resolved for final verification using existing Chromium |
| Site increment browser run | Exit 0; 2 site/map/locking scenarios passed, about 13.5 seconds |
| Report/security/form increment browser run | Exit 0; 4 scenarios passed, about 15.1 seconds |
| Feedback/responsive increment browser run | Exit 0; 2 scenarios passed, about 14.6 seconds |
| Final `npm run test:e2e` with the documented existing-Chromium executable override | Exit 0; all 11 browser scenarios passed, 0 failures, about 33.1 seconds |
| Final frontend `npm run lint` | Exit 0; no lint errors |
| Final frontend `npm run build` | Exit 0; production build succeeded; main JS about 550.6 kB / 162.0 kB gzip, with Vite's size advisory and no build errors |
| Live background map | At least one real OpenStreetMap tile loaded in the final layout test; source polygons and marker counts checked separately |
| Visual review | Inspected desktop dashboard, phone dashboard and phone site form screenshots; login and final screenshots also checked during finishing review |
| Documentation checks | Markdown fences, JSON examples and relative file-link targets passed for both READMEs, PROGRESS.md and both beginner guides |
| `git diff --check` | Passed; only normal Windows line-ending notices |
| Backend/source preservation | No backend diff; GeoJSON SHA-256 unchanged: `5196cd82da88b794d7ccc912b41689db29188b2b2970d4bb496974efdb1450d9` |

Final browser scenarios cover:

- Anonymous route protection, invalid login, client login, session restore, logout/back navigation and invalid saved tokens; a simulated failed login request has clear network wording.
- Technician login/basic dashboard, role rejection in both directions, role-home navigation and unmatched URLs.
- Real map selection, Point coordinate order, site creation, unlocked sector/position changes and saved rows.
- Reported-site field locking and allowed address updates; stale unlocked form versus a real first report results in backend 409 with unchanged coordinates.
- Real breakdown creation, trusted site/owner/sector/Point copies, initial history, all four status filters, protected details and completed history/notes.
- Direct foreign site/report IDs, blank names, coordinate bounds and inactive sectors excluded from new choices.
- Loading/empty/network-error UI with deliberately intercepted requests in the feedback test. These are explicit UI simulations, not claims about successful real API replies.
- Desktop and 390px phone layouts, table-only horizontal scrolling, form usability, all 13 polygons plus the client's markers and no uncaught page errors in the layout test.

### Environment and limits

- The Chromium download first failed and the installed Edge browser stalled while cleaning up its temporary browser profile. Final passing tests used the existing Playwright Chromium headless executable, selected through `PLAYWRIGHT_EXECUTABLE_PATH`; exact commands are in TESTING_GUIDE.md. Test setup/label/locator issues found during development were corrected before the final passing run.
- OpenStreetMap is an external tile service. Local polygons/markers render independently; a successful tile observation does not guarantee future network availability.
- The configured development database and `.env` were not changed or seeded. No existing records, passwords or source GeoJSON were deleted, relocated or overwritten. The UI uses real accounts/data and the existing backend's security/business rules.
- Phase 5 is deliberately a functional partial frontend. Full technician and statistics screens, final acceptance and external defense deliverables remain. Phase 6 was not started. No Phase 5 commit or push is authorized/performed.
- Updated planning estimate: about 80% overall (rough range 75–85%) using the visible rubric in CODE_EXPLAINED.md; not a coverage percentage or defense grade.

Suggested commit: `feat(frontend): add authenticated client workflows and Nador maps`

### Phase 5 publication authorization (2026-12-14)

- The user explicitly requested pushing the tested Phase 5 work on a new branch and merging it into `main`.
- Publication branch: `feat/phase-5-basic-react`; destination: `origin/main` in `darkaoui90/GeoAssist-`.
- Commit groups: React client workflows and Nador maps; browser tests and configuration; beginner guides and progress.
- Verification evidence remains the 53 backend groups, 11 passing browser scenarios, frontend lint/build and documentation checks recorded above. The tested implementation is unchanged during publication, and `git diff --check` passed again.
- This authorization covers Phase 5 publication only. Phase 6 has not started, and development data remains untouched.

## Supplied UML diagrams (2026-12-14)

- The user requested adding and publishing the two supplied Markdown diagram sources outside backend/frontend.
- Copied `diagramme-classes.md` and `diagramme-cas-utilisation.md` unchanged from Downloads into root-level `docs/uml/` and linked them in README.md.
- Verified each copied file's SHA-256 matches its source. This is a documentation-only addition; no application tests were rerun, diagram/model alignment was not audited, and no Phase 6 implementation was started.
- Publishing this documentation commit to `origin/main` is explicitly authorized by the user's request.
