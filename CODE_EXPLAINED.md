# GeoAssist: understand the code step by step

This is your beginner's guide to the existing foundation and Phases 1–5. Read it alongside the files. Each future phase you authorize should add its explanation here and its practical checks to [TESTING_GUIDE.md](TESTING_GUIDE.md).

## 1. What are we building?

A client owns places called sites. When equipment breaks at one of those sites, the client creates an intervention: a record asking for technical help. Later, technicians will find nearby requests, take a mission and finish it.

The backend handles accounts, sectors, sites, reporting, technician availability/position, nearby discovery, assignment, lifecycle, notes/history and client statistics. The React frontend now handles real login, client sites, breakdown reporting, lists, filters, details/history and Nador map selection. The technician screen is basic. The complete fictional Nador seed supports demonstrations.

## 2. What does MERN mean?

| Part | Its job in GeoAssist |
| --- | --- |
| MongoDB | Stores users, sectors, sites and interventions |
| Express | Receives HTTP requests and sends responses |
| React | Shows login, client forms/lists/history, Nador maps and a basic technician workspace |
| Node.js | Runs the backend JavaScript outside the browser |
| Mongoose | Helps JavaScript work with MongoDB using schemas and models |

The frontend is what people see and click. The backend decides what they are allowed to do and saves information. Postman lets us talk to the backend before the real screens exist.

Other backend packages have small supporting jobs: `bcryptjs` handles password hashing/comparison, `jsonwebtoken` signs/verifies tokens, `dotenv` loads `.env`, `cors` allows configured cross-origin browser requests, and `nodemon` restarts the server during development. CORS is not a replacement for authentication or ownership checks.

`package.json` lists dependencies and commands such as `npm test`. `package-lock.json` records exact installed dependency versions. `.env.example` shows which settings you need without containing your real secrets. `.gitignore` keeps local secrets, installed packages and generated database/build files out of Git.

## 3. Follow one request through the architecture

```mermaid
flowchart LR
    A[Postman or React] --> B[Express route]
    B --> C[Authentication and role checks]
    C --> D[Controller]
    D --> E[Service: business rules]
    E --> F[Mongoose model]
    F --> G[(MongoDB)]
```

The answer travels back to the controller, which sends JSON to Postman or React. If an operation fails, the controller forwards the error to the central error handler.

We split the work because each file should have a clear job. This is Single Responsibility. Sharing repeated validation instead of copying it everywhere is DRY: Don't Repeat Yourself.

| Folder or file | Its responsibility |
| --- | --- |
| `backend/server.js` | Configure Express, mount routes, handle errors, and start after the database is ready |
| `backend/config/db.js` | Connect to MongoDB |
| `backend/routes/` | Match a method/address to middleware and a controller |
| `backend/middlewares/` | Check authentication and allowed roles before controllers run |
| `backend/controllers/` | Read request values, call a service and send an HTTP response |
| `backend/services/` | Apply business rules and make database queries |
| `backend/models/` | Describe document fields, validation, references and indexes |
| `backend/utils/` | Small shared helpers, such as validation and API errors |
| `backend/seed/seed.js` | Add initial demonstration accounts and sectors |
| `backend/tests/` | Check behavior with a temporary real database |
| `backend/scripts/test-postman.js` | Start an isolated API/database and run saved HTTP checks |
| `postman/collections/phase1/` | Saved requests and assertions |
| `frontend/src/App.jsx` | Frontend routes: which page appears for each URL |

## 4. Understand the four main models

A MongoDB collection is a group of similar records. Each record is called a document. Its `_id` is its identifier.

### User

`User.js` describes a name, normalized unique email, hashed password and role. Roles are `client` and `technicien`. Technician availability starts at `false`.

The password has `select: false`. Ordinary Mongoose queries leave it out. Login deliberately asks for it with `.select("+password")` so bcrypt can compare it. Login then builds a safe response without the password.

### Secteur

`Secteur.js` describes a sector's unique uppercase code, label and active flag. Only active sectors may receive new sites or new reports. Existing reports stay readable when their sector becomes inactive.

### Site

`Site.js` describes a physical place: name, address, owning client, sector and location. The `client` field stores a User ID, and `secteur` stores a Secteur ID.

### Intervention

`Intervention.js` describes the breakdown: title, description, client, site, copied sector/location, technician, status, notes, history and dates.

`timestamps: true` makes Mongoose add `createdAt` and `updatedAt`. A new intervention starts without a technician. The schema already contains fields for later work, but having a field does not mean its endpoint is implemented.

The model also has a partial unique index on `technician` for `affectee`/`en_cours` records with an assigned technician. It prevents the same technician from having two active missions in the database. The Phase 3 assignment endpoint combines this existing index with eligibility checks and a conditional update.

```mermaid
flowchart LR
    U[Client User] -->|owns| S[Site]
    S -->|belongs to| SE[Secteur]
    I[Intervention] -->|references| S
    I -->|records its author| U
    I -->|copies its sector from the site| SE
    I -->|can later be assigned to| T[Technician User]
```

## 5. Foundation: authentication and authorization

Authentication asks: "Who are you?" Authorization asks: "Are you allowed to do this?"

When you log in:

1. `authRoutes.js` sends the login request to `authController.js`.
2. The controller checks that email/password are provided as strings.
3. `authService.js` normalizes the email and finds the account.
4. bcrypt compares the supplied password with the stored hash.
5. If it matches, the service signs a JWT containing `userId`, with a one-day expiry.
6. The controller sends the token and a safe user summary.

A hash is a one-way password representation. bcrypt compares passwords without recovering the original password from the hash.

A JWT is a signed token. It is not encryption: do not put secrets in its payload. The signature lets the server detect changes. `JWT_SECRET` is the server's signing secret, loaded from `.env`.

For a protected request, `authenticate.js` verifies the token, checks its user ID and loads the current user from MongoDB. It puts that user on `req.user`.

`seed/seed.js` creates initial users with bcrypt hashes and adds Nador sectors, sites and intervention fixtures. Its `$setOnInsert` updates only insert missing records; they do not overwrite existing matching records. Updates disable automatic timestamp rewriting, so reruns also preserve existing dates. Stable fixture IDs identify a site/report even after a user edits its name/title.

`authorizeRoles("client")` then allows a client through and rejects other roles. Resource ownership still needs a separate check: being a client does not make every site yours.

## 6. Foundation: sites and geographical positions

`siteService.js` validates a site's text, sector and position. It obtains the client ID from `req.user`, never from a client-supplied ownership field.

The location uses GeoJSON:

```javascript
{
    type: "Point",
    coordinates: [-2.9066678, 35.211686]
}
```

The order is **longitude, then latitude**. Longitude must be between -180 and 180; latitude between -90 and 90. The service requires exactly two finite numbers.

The shared `pointSchema.js` describes this structure for the models. The intervention's `2dsphere` index supports the geographical distance search added in Phase 2. An index is a database lookup aid; adding the index alone does not implement a search endpoint.

## 7. Phase 1: the files added or changed

| File | What Phase 1 does there |
| --- | --- |
| `routes/interventionRoutes.js` | Adds POST/list/detail routes, authentication and role checks |
| `controllers/interventionController.js` | Passes request data to services and returns JSON |
| `services/interventionService.js` | Creates reports, scopes reads and validates filters |
| `services/siteTransaction.js` | Shares transaction handling between reports and site edits |
| `services/siteService.js` | Checks the site freeze rule within that transaction |
| `utils/validation.js` | Shares ID, nonblank text and allowed-field checks |
| `models/Intervention.js` | Adds an index on `site` to help the freeze check |
| `controllers/authController.js` | Handles a missing request body with 400 |
| `middlewares/authenticate.js` | Rejects malformed JWT identities with 401 |
| `server.js` | Mounts intervention routes, safely handles malformed JSON and exports the app for tests |
| `package.json` | Uses Node's built-in test runner and adds the Postman test command |
| `.env.example` | Shows the JWT secret setting and replica-set URI option |
| Root `.gitignore` | Excludes the local `.data` database folder |
| Tests and Postman files | Exercise valid requests, rejected requests and concurrent requests |
| `README.md` and `PROGRESS.md` | Explain setup, contract, audit findings and observed results |

The sector/site code that was already present was kept. This phase extends the existing architecture using CommonJS `require` and `module.exports`; it does not introduce TypeScript or a new framework.

## 8. Phase 1: trace a report from start to finish

Suppose client 1 sends:

```json
{
  "title": "Broken pump",
  "description": "Water is leaking.",
  "site": "an-actual-site-id"
}
```

The ID above is explanatory: a real request needs a valid ID returned by the API.

### The route is the entrance

In `interventionRoutes.js`:

```javascript
router.post("/", authorizeRoles("client"), controller.createIntervention);
```

`server.js` mounts this router at `/api/interventions`, so `/` here means `POST /api/interventions`. Authentication already runs through `router.use(...)` before this handler.

### The controller passes the right information

```javascript
const intervention = await interventionService.createIntervention(req.body, req.user._id);
res.status(201).json(intervention);
```

`req.body` contains the JSON sent by the caller. `req.user._id` comes from verified authentication. The controller does not ask the caller who the client is.

`async` means a function can wait for asynchronous work. `await` waits for a database result before continuing. `try/catch` lets the controller forward failures with `next(error)`.

### The service applies the rules

`createIntervention` does the following:

1. Allows only `title`, `description` and `site` fields.
2. Requires nonblank title/description strings and a valid site ID.
3. Starts the shared site transaction.
4. Checks that the site exists and belongs to the authenticated client.
5. Checks that its sector exists and is active.
6. Copies the site's sector and geographical coordinates.
7. Saves the new intervention with `a_prendre_en_charge` and its initial history entry.

The client cannot choose their own status or position by adding extra fields: validation rejects those fields.

This line creates a new array containing the site's coordinate values:

```javascript
coordinates: [...site.location.coordinates]
```

The `...` is the spread operator. The report stores its own position snapshot. It also keeps a reference to the site so we can display the site's current name/address.

History records the starting status, actor and date. The date comes from the history schema's `Date.now` default. The intervention's creation date comes from Mongoose timestamps. Status and initial history are inserted in the same document write.

## 9. Phase 1: why transactions are necessary

Imagine these requests arrive together:

- A client reports a breakdown at position A.
- Another browser tab changes the site to position B.

Checking "does a report exist?" and saving afterward leaves a gap. Both requests might pass their checks before either saves.

`siteTransaction.js` makes both operations write the same site first:

```javascript
{ $inc: { __v: 1 } }
```

`$inc` means increase a number by one. `__v` is Mongoose's version field. Here, we explicitly use a version increment as a shared database write; `__v` alone does not automatically make every operation safe.

Because both transactions write that site, MongoDB detects a conflict if they overlap. The transaction helper can retry retryable conflicts using current committed data. We do not start parallel operations inside one transaction.

The code passes `session` to each database operation in the callback. A session ties those operations to the same transaction. If a check fails, the version increment and other writes are rolled back.

There are two valid orders:

| First successful operation | Result |
| --- | --- |
| Site edit | The report reads and copies the new position/sector |
| Report | The edit sees an intervention and refuses a real position/sector change with 409 |

The check uses `Intervention.exists({ site: siteId }).session(session)`. This asks whether at least one intervention refers to the site. It also works for interventions that existed before this phase; no new lock flag needs backfilling.

MongoDB transactions need a replica set or sharded deployment. A local one-member replica set is enough for development. It supports transactions but does not provide extra backup copies. Atlas also supports transactions. A standalone server returns the clear 503 configuration error tested in this phase.

The server still allows changing a reported site's name/address and resubmitting its unchanged sector/coordinates. The freeze applies to actual sector/location changes.

## 10. Phase 1: who can read which interventions?

The service builds an access filter first:

```javascript
if (user.role === "client") return { client: user._id };
if (user.role === "technicien") return { technician: user._id };
```

`Intervention.find(filter)` then asks MongoDB for only the records allowed by that filter. This also applies when the user adds status/sector filters.

For details, the query combines the requested ID with the participant condition:

```javascript
Intervention.findOne({ _id: id, ...accessFilter(user) })
```

That means "find this ID AND make sure this user is a participant." If it finds nothing, the response is 404. An unassigned technician cannot inspect the full details of an open report in this phase.

The service uses `.populate("site", "name address")` and a similar sector population. `populate` looks up the referenced record and includes selected information. It does not copy the whole User record or expose a password.

The list sorts by `createdAt: -1`, which means newest first. `_id: -1` supplies an extra ordering rule for equal creation timestamps.

## 11. Phase 1: validation and errors

`validation.js` shares three small helpers:

- `validateId`: accepts a MongoDB ObjectId or its valid hexadecimal string form.
- `validateText`: requires a string with something other than whitespace.
- `validateFields`: requires a nonempty object containing only allowed keys.

Services separately require the fields needed for that operation. An allowlist alone does not make every allowed field required.

`ApiError` is an Error with an HTTP status attached:

```javascript
throw new ApiError(403, "Access forbidden");
```

The central handler in `server.js` turns it into a response such as:

```json
{ "message": "Access forbidden" }
```

Malformed JSON and Mongoose validation errors get 400. Duplicate-key conflicts get 409. Unexpected errors are logged on the backend, while the caller receives a generic 500 response.

## 12. How the tests prove the rules

`tests/phase1.test.js` uses Node's built-in test runner. `tests/helpers/mongo.js` starts a real temporary MongoDB replica set, and the tests send actual HTTP requests to Express.

They run the real seed twice, log in, send valid and invalid requests, switch accounts, test filters, verify snapshots/history and check concurrent requests. Another test starts a standalone MongoDB to verify the 503 response and absence of partial changes.

The Phase 1 tests insert assignment directly to check technician access. That is a fixture: it prepares a situation for a test. The additional Phase 3 tests now exercise actual assignment through HTTP as well.

`scripts/test-postman.js` performs a separate saved HTTP run against another temporary database/API. The saved requests include assertions for expected results.

In `server.js`, this condition keeps startup separate from importing the app:

```javascript
if (require.main === module) {
    startServer();
}
```

Running `node server.js` starts the normal server. Importing it in a test returns the Express app so the test can choose a temporary port and database.

Tests show that the cases we exercised passed. They cannot promise that every possible input, deployment or future feature works. Frontend lint/build success checks the starter application and Nador map component, not a finished client/technician user journey.

## 13. How far along is the whole project?

After Phase 5, **about 80% of the complete project** is a reasonable working estimate, with a rough range of 75-85%. It is a planning judgment, not a measured coverage score or an official defense grade. Earlier estimates were 35% after initial Phase 1, 40% after the Nador update, 50% after Phase 2, 60% after Phase 3 and 65% after Phase 4.

Here is the rubric used to make that estimate visible:

| Area | Weight out of 100 | Estimated earned points | Evidence |
| --- | --- | --- | --- |
| Backend functionality | 50 | 50 | Requested MVP API scope implemented, including client statistics; final acceptance still pending |
| React product interface | 30 | 18 | Real authentication, client site/report workflows and Nador maps; full technician and statistics screens remain |
| Testing and technical documentation | 10 | 9 | 53 backend groups, 11 browser scenarios and beginner guides; later UI workflows still need checks |
| Defense and final deliverables | 10 | 3 | Complete Nador demo seed and code walkthroughs verified; final acceptance/external deliverables remain unverified |
| **Total** | **100** | **80** | **Approximate overall completion** |

External deliverables include Jira, Figma and diagrams. Their completion has not been established here; that does not prove you have not worked on them elsewhere.

The Phase 1 implementation itself is complete against its current scope, with its checks passing. That is different from the whole project being complete.

Still to implement or complete: full technician and statistics frontend workflows, their tests, final acceptance and defense deliverables. The seed includes a reproducible statistics example, and the required lifecycle unit checks are present. Phase 6 has not started.

## 14. Explain Phase 1 in your defense

Try explaining this in your own words:

> A client logs in and reports a breakdown on a site they own. The server takes the client's ID from the token, checks that the site's sector is active, and copies the site's position and sector into the report. It saves the initial status and history together. Queries restrict access to the author or assigned technician. Site edits and report creation use a shared transaction so simultaneous requests cannot break the location freeze rule.

Questions to practise:

1. Why should the server use `req.user._id` instead of a client ID sent in the body?
2. What is the difference between checking a role and checking ownership?
3. Why copy a site's coordinates into its intervention?
4. Why is checking for interventions before a normal save insufficient under concurrency?
5. Why does an unassigned technician get 404 for full details?
6. Which functionality is still missing, even though its model fields already exist?

If you can answer these, you understand the main decisions in this phase.

## Nador update: one source for the seed and maps

The geographical reference is `data/nador-sectors.geojson`. It is a byte-for-byte copy of the user's file, including its 13 codes, French/Arabic names, polygon coordinates, notes and sources. The copy's SHA-256 hash is `5196cd82da88b794d7ccc912b41689db29188b2b2970d4bb496974efdb1450d9`.

`backend/config/nador.js` reads the file using Node's built-in `fs` module and exports the geography and its 13 sector codes. `backend/seed/nadorData.js` reuses that geography. Its `pointFor` helper takes `anchor_lon` and `anchor_lat` from a feature and returns a GeoJSON Point. The seed uses these supplied representative points instead of inventing positions. These are fictitious demonstration locations, not verified street addresses.

The seed inserts 13 sectors with `code` and `label` taken from the file's `code` and `name_fr`. Arabic names stay in the shared file and appear on the map; we did not add polygons to the sector/site/intervention models. New users include two technician Point positions. The original six sites and ten reports keep their stable IDs. Phase 4 adds a seventh site and three reports, for thirteen total, while preserving all four statuses. At most one active demo mission is assigned to each technician.

The `insertMissing` helper uses `$setOnInsert`: insert the supplied values if the record is missing, otherwise keep it. Stable IDs identify demo sites and reports after edits. `timestamps: false` stops a seed rerun from replacing existing dates; new records receive dates explicitly. Intervention fixture insertion also uses `withSiteTransaction`, so it participates in the same site-write protection as API creation. Inactive sectors or occupied technicians can cause new fixtures to be skipped.

Nothing in this seed deletes or moves old records. An older database can still contain legacy sectors in API results. Selecting Nador codes and cleaning/migrating older data are separate tasks; removal needs the user's permission. This update changes the new demo dataset, not existing ownership, locations or historical reports.

The initial `frontend/src/components/NadorMap.jsx` imported the GeoJSON as text with Vite's `?raw` option. Phase 5 shares that reading through `services/nador.js` so the sector choices use the same codes. `MapContainer` initializes the map on the Centre-ville point, `TileLayer` supplies the OpenStreetMap basemap, and each `GeoJSON` component draws one polygon. A `Tooltip` shows its existing French/Arabic names and code. Rendering names as React text avoids treating file properties as HTML. Leaflet's stylesheet and a fixed map height make the map render correctly.

Notice the two coordinate conventions:

```javascript
// Stored GeoJSON point:
coordinates: [anchor_lon, anchor_lat]

// Leaflet's center prop:
center: [anchor_lat, anchor_lon]
```

The original polygon coordinate order is passed to the GeoJSON layer unchanged. Do not reverse polygon arrays manually: the GeoJSON layer understands them already.

The file explicitly says its boundaries are unverified and contains no city-wide boundary. Therefore the map labels them illustrative; these polygons are not presented as an official legal boundary or used as a new hard API geofence. The existing Point validation still checks valid geographic numbers and ordering. The extra ray-casting test checks that demo anchors lie inside the supplied polygons; it does not verify the polygons against the real world.

The geographical preview originally added no workflow controls. Phases 2 and 3 added backend APIs below; Phase 5 connects the client screens and reuses the map. `AGENTS.md` records the Nador-only rule for future development sessions.

Component reference: [React Leaflet v5 components](https://react-leaflet.js.org/docs/api-components/).

## Phase 2: understand the three new endpoints

### Three geographical words without the jargon

**GeoJSON Point** is a map pin written as data. `type: "Point"` says it is one position, and `coordinates: [longitude, latitude]` gives its location. For Nador Centre-ville we use `[-2.9273164, 35.1778755]` from the supplied file. Sector polygons are outlines, not pins; they stay separate.

**2dsphere** is MongoDB's geographical lookup index. Think of it as a map-aware index that helps find positions on a round Earth. Our existing index is on `Intervention.location`. It does not contain technician positions: we pass the technician's saved point as the search center.

**$geoNear** is the database instruction that says: "start at this pin, find matching records within this distance, calculate their distances, and return the nearest first." It must be the first stage of this aggregation and needs a geospatial index. These are straight-line distances, not driving directions. See the [MongoDB $geoNear reference](https://www.mongodb.com/docs/manual/reference/operator/aggregation/geonear/).

### What was added or changed?

| File | Responsibility in Phase 2 |
| --- | --- |
| `routes/technicienRoutes.js` | Protect both PATCH routes with authentication and the technician role |
| `controllers/technicienController.js` | Read request data/current user, call the matching service, return JSON or forward an error |
| `services/technicienService.js` | Validate and update the logged-in technician's availability or position |
| `utils/validation.js` | Now also owns the existing strict GeoJSON validation |
| `services/siteService.js` | Imports that validator instead of keeping a duplicate function |
| `services/interventionService.js` | Adds eligibility checks and the nearby aggregation |
| `controllers/interventionController.js` | Adds the nearby request handler |
| `routes/interventionRoutes.js` | Registers technician-only `/proches` before `/:id` |
| `server.js` | Mounts the technician router at `/api/techniciens` |
| `config/nador.js` | Reads the shared reference once and supplies its 13 sector codes |
| `seed/nadorData.js` | Reuses the shared config; source geometries, seed positions and IDs are unchanged |
| `tests/phase2.test.js` | Tests the endpoints with real HTTP and temporary real MongoDB |
| `scripts/test-postman.js` | Can run either collection or both; creates an unassigned test account only for Phase 2 runs |
| `package.json` | Adds `npm run test:postman:phase2` |
| `postman/collections/phase2/` | Saved requests and assertions for demonstration/regression |

No schema, database migration or new dependency was needed. No frontend workflow was added in this phase.

### Function 1: updateAvailability

The body must contain only `available`, and its value must be a boolean:

```javascript
typeof data.available === "boolean"
```

This is why `false` is accepted but `"false"`, `0` and `null` are rejected. Checking `if (!data.available)` would be wrong here: it would reject the valid value false.

The service updates only this field:

```javascript
{ $set: { available: data.available } }
```

`$set` means "replace the named field with this value." The query uses the ID from `req.user._id` and also matches role `technicien`. The body cannot choose another user or change their role. `returnDocument: "after"` gives us the updated record; `runValidators: true` also applies model validation.

There is no Intervention update in this function. That is how changing availability leaves an existing mission alone. Being available and being free of active missions are separate checks; turning availability on while busy does not make the technician eligible to search.

### Function 2: updatePosition

The accepted body is `{ location: { type: "Point", coordinates: [...] } }`. `validateLocation` requires exactly two finite numbers, correct longitude/latitude ranges and type Point. We moved the existing site validator into `utils/validation.js`, so both features use the same rules.

The point and server date are set in one database operation:

```javascript
{ $set: {
    location: { type: "Point", coordinates: [...data.location.coordinates] },
    positionUpdatedAt: new Date()
} }
```

A single-document update is atomic: readers cannot see just half of these field changes. We do not need a multi-document transaction for this update. The input date is not trusted; the server makes its own date. Extra top-level fields such as `positionUpdatedAt`, `available` or `userId` are refused.

Availability and existing interventions are untouched. A technician can update their position while unavailable or assigned; the eligibility conditions apply when they search.

Validation can enforce the coordinate order expected by the code, but it cannot recognize every accidentally swapped pair when both numbers are within legal ranges. Use the supplied Nador examples and the right order. The unverified polygons are still not used as an official hard geofence.

### Function 3: getNearbyInterventions

The function receives the radius text and the authenticated user. Authentication loads the user from MongoDB on each request; availability/position are not stale values copied into a login token.

It performs these checks in order:

1. Radius is one plain decimal string, converted to a finite number between 0.1 and 50 km. Invalid radius gives 400.
2. The technician is available. Otherwise 409.
3. There is a saved valid position. Missing position gives 409.
4. `Intervention.exists` checks whether this technician has an `affectee` or `en_cours` mission. If yes, 409.
5. It gets the IDs of sectors matching the exact 13 codes from the Nador file.
6. It runs the aggregation described below.

The decimal check is a small regular expression: `^` and `$` require the entire string to match, `\d+` means one or more digits, and `(\.\d+)?` allows a decimal point followed by digits. It rejects repeated query values, blanks, scientific notation and hexadecimal. `Number(radius)` then converts valid text such as `"10"` into the number 10.

### Read the aggregation as a short set of instructions

| Stage | Simple explanation |
| --- | --- |
| `$geoNear` | Start at the saved technician point; filter pending, unassigned Nador reports and calculate nearest-first distances |
| `$limit: 5` | Keep at most five results, before doing name lookups |
| Site `$lookup` | Find the referenced site so we can display its name |
| Sector `$lookup` | Find the sector code and French label |
| `$project` | Build only the permitted response fields and convert distance to km |

The important search options are:

```javascript
key: "location",
distanceField: "distanceMeters",
maxDistance: radiusKm * 1000,
spherical: true
```

`key` selects the field with the existing `2dsphere` index. `distanceField` names the calculated distance. The request uses kilometers, while MongoDB's GeoJSON distance limit uses meters, so `10 * 1000` becomes 10,000 meters. `spherical: true` uses spherical geometry.

The `query` inside `$geoNear` filters `status: "a_prendre_en_charge"`, `technician: null` and membership in the 13 Nador sectors. It does not filter sector activation: an existing request remains treatable if that sector is later disabled. Legacy records are preserved but do not enter Nador discovery.

`$geoNear` already gives nearest-first order, so we do not sort again in JavaScript. `$arrayElemAt` takes the first joined record's value because lookup results are arrays. The site name becomes null if a legacy record's referenced site is missing. `$divide: ["$distanceMeters", 1000]` converts output meters into kilometers.

### Limited discovery does not mean full access

Nearby results contain only `_id`, `title`, `siteName`, `secteur` (ID/code/label) and `distanceKm`. The output excludes descriptions, client identity, addresses, exact coordinates, notes and history.

The existing full-detail query still requires the author or assigned technician. Discovering a pending request does not assign it to you; requesting its full details as an unassigned technician still returns 404.

`/proches` must appear before `/:id`, or Express would read the word `proches` as an intervention ID and call the wrong handler. The technician-only middleware is applied before the nearby controller.

### What the tests establish

We tested availability before implementing position, and position before implementing nearby search. The nine Phase 2 groups cover valid updates, strict booleans/GeoJSON, caller identity/roles, dates, mission preservation, invalid radius values, unavailable technicians, missing positions, both active mission statuses, and real indexed search.

The distance test creates reports at the 13 supplied Nador representative points in reverse distance order. A separate spherical formula computes expected distances; it is only a test helper, not application search code. Comparing independent expected results for 0.1, 0.5, 1, 2, 10 and 50 km helps catch unit errors, filtering errors and incorrect ordering. A small tolerance accounts for slightly different Earth-radius constants.

The tests inspect every response's keys to detect private-field leaks. They also check inactive-sector behavior, completed missions, empty results and full-detail protection. Postman runs actual requests against a second isolated database/API with an unassigned test technician, leaving the seed's busy missions intact.

Search is a read at a moment in time. Another request can change availability or claim an intervention after the results are returned. The Phase 3 assignment endpoint below rechecks the rules and handles concurrent claims; search itself does not reserve anything.

### Explain Phase 2 during the defense

> I save a technician's availability as a real boolean and their position as a GeoJSON Point with a server date in the same update. Only authenticated technicians can use these routes. Before nearby search, I check availability, position and active missions. MongoDB's $geoNear uses the existing 2dsphere index to return pending Nador reports by distance. I convert kilometers to meters for the query, keep the nearest five, then return only limited discovery information with distances in kilometers.

Practise answering: why must `$geoNear` come first, why multiply/divide by 1000, why is availability different from having no active mission, why is one `$set` enough for point/date, and why must assignment recheck eligibility later?

## Phase 3: assignment, lifecycle, notes and history

### Atomic updates and concurrency in simple English

**Concurrency** means requests overlap. Two technicians might click "accept" before either sees the other's result. A normal JavaScript check followed by a separate save leaves a gap where both can believe the record is available.

An **atomic conditional update** tells MongoDB: "change this document only if these conditions are still true." Checking that condition and changing the document happen as one database operation. The second request must match the new state; it cannot rely on its earlier view. MongoDB explains this behavior in its [single-document atomicity reference](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/).

For example:

```javascript
// Condition: the report must still be waiting and unassigned.
{ _id: id, status: "a_prendre_en_charge", technician: null }

// Changes saved together:
{
    $set: { status: "affectee", technician: technician._id },
    $push: { history: { status: "affectee", actor: technician._id, date: new Date() } }
}
```

`$set` replaces named fields. `$push` appends one element to an array. Because they are in the same update, a successful assignment cannot save its new status without its history entry. A failed conflicting write saves neither.

### Files changed and their jobs

| File | Phase 3 responsibility |
| --- | --- |
| `services/interventionService.js` | Adds acceptance, status transitions and note append; shares the Nador-sector ID lookup with nearby search |
| `services/technicienService.js` | Adds shared `checkTechnicianEligibility` for both searching and accepting |
| `utils/validation.js` | Adds shared numeric `validateRadius`; existing ID/text/field validation is reused |
| `controllers/interventionController.js` | Adds three small handlers: pass request/current user to the service, send success JSON, forward errors |
| `routes/interventionRoutes.js` | Adds the three routes and technician-only protection for assignment/status changes |
| `tests/phase3.test.js` | Sends real HTTP requests against a real temporary database, including repeated races |
| `tests/phase3.unit.test.js` | Tests five business cases with mocked model calls, without starting MongoDB |
| `scripts/test-postman.js` | Supports a Phase 3 collection and its isolated unassigned technician |
| `package.json` | Adds `npm run test:postman:phase3` |
| `postman/collections/phase3/` | Saves 30 requests and their assertions for the full lifecycle demonstration |
| README, progress and both guides | Record the contract, simple explanations, manual steps and checks actually run |

No model/index change, dependency or new transaction was needed. The seed and geographical file were preserved. The existing site transaction still protects Phase 1 site snapshots; the new actions operate on one intervention at a time.

### Function: checkTechnicianEligibility

The helper requires role `technicien`, availability true, a saved valid Point and no active intervention. `Intervention.exists` checks for the technician's `affectee` or `en_cours` mission. Searching and accepting now call this same helper, so the rules are not copied in two places.

Authentication loads the technician profile again for every request. Acceptance uses that request's saved position/availability, not values returned by an earlier search or an identity supplied in the body. `validateRadius` accepts only a finite number from 0.1 to 50. Nearby GET first converts its validated text query value to a number; acceptance requires a JSON number directly.

The early busy check gives a useful error, but a check alone is not a concurrency lock. The unique index is still needed for the race described below.

### Function: acceptIntervention

The controller passes the intervention ID, `{ radius }` and the authenticated user. The service validates them, checks eligibility, and obtains the 13 Nador sector IDs through `getNadorSectorIds`.

Its update filter requires all of these conditions:

- Correct intervention ID.
- Status `a_prendre_en_charge`.
- No technician yet.
- A sector from the supplied Nador reference.
- A position inside the selected circle around the technician's saved point.

The circle uses `$geoWithin` with `$centerSphere`, in the update filter itself. Unlike Phase 2's `$geoNear` distance in meters, `$centerSphere` expects an angular radius in radians. Dividing the radius in km by an approximate Earth radius of 6378.1 km supplies it. We keep longitude first. This circle is a distance check, not an administrative-sector polygon or an official city boundary. See [MongoDB's $centerSphere reference](https://www.mongodb.com/docs/manual/reference/operator/query/centersphere/).

When two technicians claim the same report, the first update changes its status and technician. The second update no longer matches the pending/unassigned conditions and receives 409. It adds no history entry.

When one technician claims two different reports, both reports could independently match their pending conditions. The existing partial unique index handles this other race: it refuses a second active record with the same technician ID. MongoDB reports duplicate key code `11000`; the service converts that to HTTP 409. This is why both the conditional update and the index are necessary.

An existing intervention in an inactive Nador sector is still treatable. New acceptance excludes legacy sectors, matching nearby search, while their data remains intact. A failed update returns 404 if the target is missing, otherwise 409 for a state/proximity/scope conflict.

### Function: updateInterventionStatus

The requested target must be a known status string. A tiny map gives the required current status:

```javascript
{ en_cours: "affectee", terminee: "en_cours" }
```

This means: to become `en_cours`, it must currently be `affectee`; to become `terminee`, it must currently be `en_cours`. Other known targets are invalid transitions and return 409. Unknown status values or bad types return 400.

The database filter includes the assigned technician and required current status. The update sets the target status and pushes its history entry together. Completion additionally sets `closedAt` using the same Date object as that history entry.

Only one of two duplicate starts or finishes can match the old status. Skips, reversals, repeats and reopening all fail. Missing or foreign intervention IDs return 404 after a participant-scoped existence check.

Finishing changes only the intervention. Its completed record no longer matches the partial index's active statuses, so the technician can accept another mission if available. There is no separate "busy" flag to clear, and no automatic availability change. An assignee may still finish while unavailable; availability is required for a new mission, not for finishing an existing one.

### Function: addInterventionNote

The service accepts only `text`, requires a nonblank string, trims surrounding whitespace and checks the 1000-character maximum. Author and date always come from the server.

It reuses the existing participant filter: client authors match `client: user._id`, and technicians match `technician: user._id`. Then the note update adds `status: { $ne: "terminee" }`, meaning "status is not completed."

These conditions are in the same `findOneAndUpdate` that pushes the note. We do not read "open," wait, then save an entire stale document. That separate pattern could allow a late note or overwrite another note.

If the note wins the database order first, closure keeps it. If closure wins first, the append no longer matches and returns 409. Multiple open-record appends use `$push`, so they keep each other's notes. A participant-scoped existence check distinguishes a closed record from a missing/foreign one without exposing another client's journal.

Notes are observations, not status transitions, so they go into `notes` without adding a status-history entry. The existing detail endpoint continues returning both arrays after closure to the author and assigned technician. The controller returns 201 with the updated intervention for a successful append.

### What the tests prove, and what they do not

We first ran all 23 existing groups. Then assignment passed 7 integration groups, assignment/lifecycle passed 12, and all three tasks passed 17. Five focused unit checks verify valid assignment preparation, unavailable/busy rejection, refusing completion before start, and duplicate-index conflict conversion.

The real HTTP/database tests repeat the two assignment races 10 times each, duplicate starts/closures 10 times, a 20-note concurrent append batch and closure/note races 20 times. They check stored documents, history counts, losing records and late-note rejection, rather than only trusting response codes. A direct conflicting database write independently verifies the actual partial index.

Unit tests deliberately replace model calls with small test doubles; they do not establish MongoDB concurrency behavior. The separate real-database tests establish the observed race behavior. All cleanup is in disposable databases, never your development data.

At Phase 3 completion, the automatic suite covered 45 groups. Saved Phase 3 Postman checks exercise 30 real requests with 38 assertions. Tests establish the cases exercised; they cannot prove every possible deployment or input. Phase 4 adds statistics below; product workflow screens remain later work.

### Explain Phase 3 during the defense

> I recheck the technician's eligibility, then accept only a still-pending, unassigned Nador intervention inside the radius. The database condition prevents two technicians taking the same report, and the partial unique index prevents one technician having two active reports. Every status change appends its history in the same update. Only the assignee can start then finish. Notes also check participation and open status inside their append, so closure blocks later notes. Finishing frees the active index slot without changing availability.

Practise answering these questions:

1. Why is a JavaScript busy check insufficient for simultaneous requests?
2. Which race is stopped by the pending-status condition, and which by the unique index?
3. Why must status and history be in one write?
4. Why is a note's open-status check part of the update filter?
5. How does completion free a technician without a new `busy` field?
6. Why do unavailable assignees still get to finish an existing mission?

## Phase 4: statistics and the complete seed

### The feature in one sentence

For the logged-in client, the server groups their Nador reports by sector and returns how many exist, how many are completed, and the average time those completed reports took.

The route is `GET /api/statistiques/secteurs`. You can supply `startDate` and `endDate` together as `YYYY-MM-DD`; leaving both out requests all-time statistics. The route reuses authentication and `authorizeRoles("client")`.

### Files and functions

| File/function | What it does |
| --- | --- |
| `routes/statistiqueRoutes.js` | Defines the client-only `/secteurs` statistics route |
| `controllers/statistiqueController.js` | Passes `req.query` and the authenticated client's ID to the service, then returns JSON |
| `services/statistiqueService.js` / `parsePeriodDate` | Validates one real calendar date and converts it to UTC midnight |
| Same service / `getSectorStatistics` | Validates the period, builds the authenticated/Nador filter and executes the MongoDB aggregation |
| `services/secteurService.js` / `getNadorSectorIds` | Shared database lookup for the 13 reference sector IDs, including inactive ones |
| `services/interventionService.js` | Reuses the moved sector-ID helper; nearby/assignment behavior is preserved |
| `server.js` | Mounts the statistics router at `/api/statistiques` |
| `seed/seed.js` / `insertDemoIntervention` | Shares safe fixture creation, history dates, optional notes and site snapshots across original and statistics examples |
| `tests/phase4.test.js` | Real HTTP/database checks for statistics, period validation and seed upgrades/preservation |
| `tests/phase1.test.js` | Updates the fresh seed expectations to seven sites/thirteen reports |
| Postman collection, runner and package script | Save/run the Phase 4 endpoint demonstration against an isolated database |

No model change or new package was needed. Counts and averages are computed by MongoDB, not by fetching every report into JavaScript.

### Dates: why validation needs two checks

`parsePeriodDate` first requires a string with four year digits, two month digits and two day digits. It then builds a Date at UTC midnight. A finite timestamp alone is insufficient: JavaScript can normalize an impossible day such as February 30 into March. Comparing the date's ISO calendar part with the original input catches that normalization.

Both period bounds must exist together. The start must not be later than the end. Repeated date parameters become arrays and fail the string check. Unknown query fields are rejected, so a caller cannot supply a different client identity.

We include the entire end day by moving the upper bound to midnight of the following day:

```javascript
match.createdAt = { $gte: start, $lt: end };
```

Here `end` has already been moved forward one UTC calendar day. `$gte` means greater than or equal; `$lt` means less than. For November 20, this includes 00:00:00 through 23:59:59.999 and excludes November 21 at midnight. This avoids guessing the last instant of a day or relying on the computer's local timezone.

We filter `createdAt`, not `closedAt`. A report created inside the period and completed afterward still belongs to that period's report cohort, and its full completed duration is used. Without either period parameter, there is no creation-date condition.

### Read the aggregation one stage at a time

| Stage | Simple explanation |
| --- | --- |
| `$match` | Keep this client's records, Nador sector IDs and the selected creation period |
| `$group` | Put records in sector buckets; count all reports and completed ones, and calculate the average |
| `$lookup` | Attach each sector's current French name/code from the sectors collection |
| `$project` | Return only the sector identity/name and three statistics |
| `$sort` | Keep a predictable sector-code order |

`$avg` is an accumulator inside `$group`, not a separate pipeline stage. For each completed report, it receives:

```javascript
{ $divide: [{ $subtract: ["$closedAt", "$createdAt"] }, 60000] }
```

Subtracting dates gives milliseconds. There are 60,000 milliseconds in one minute, so dividing converts the elapsed time to minutes. Open reports receive `null` from `$cond`, which means "if this condition is true, use this value; otherwise use that value."

MongoDB's `$avg` ignores null/non-numeric values. If there are no numeric durations, its result is null. A real zero is numeric and remains zero. See the [MongoDB $avg reference](https://www.mongodb.com/docs/manual/reference/operator/aggregation/avg/) and [date subtraction reference](https://www.mongodb.com/docs/manual/reference/operator/aggregation/subtract/).

For the required example:

| Report | Completed? | Value sent to the average |
| --- | --- | --- |
| A | Yes | 30 minutes |
| B | Yes | 90 minutes |
| C | No | null, ignored |

`total = 3`, `completed = 2`, and `(30 + 90) / 2 = 60`. Dividing by all three reports would incorrectly give 40. The completed count uses `$sum` with a condition that contributes 1 for `terminee` and 0 otherwise.

An old completed record with no closure date still counts as completed by status, but its missing duration is not averaged. Existing inactive Nador sectors are included because the sector-ID lookup does not filter `active`. Sectors with no matching reports have no group, so an empty result is `[]`.

### Why the client cannot read somebody else's statistics

The service receives `req.user._id` from verified authentication. `$match` uses that ID before grouping. It does not take a client ID from the URL or body. Another client's reports in the same sector therefore cannot increase the count or change the average.

The Nador filter comes from the same reference-sector helper used by discovery and assignment. Legacy sector records remain untouched in the database but are outside these Nador statistics. Sector labels come from the lookup; no private site descriptions, notes or client profiles are returned.

### Completing the seed without resetting old work

The inspected script already supplied four users, thirteen sectors, six sites and ten interventions. Instead of rewriting those stored records, Phase 4 keeps their IDs and adds a seventh site plus three interventions in `NDR-AREA-008`, Quartier administratif, for client 1.

Two completed examples last 30 and 90 minutes; one remains pending. They are created at 08:00, 10:00 and 12:00 UTC on a day chosen two days before first insertion. Completed examples have assignment/start/closure history and resolution notes. The pending one has its creation entry and a client observation. This makes the 3/2/60 result easy to demonstrate in one sector.

`insertDemoIntervention` is a small private seed helper reused by the original and new examples. It skips existing IDs, reads the stored site inside the existing site transaction, checks active-sector/busy constraints for new fixtures, builds matching dated history and uses `insertMissing` to insert only absent records. It copies the site's actual Point and owner instead of making up ownership or coordinates.

`insertMissing` still uses `$setOnInsert` and disables automatic timestamp rewriting. Names, statuses, passwords, notes and dates on existing records stay unchanged. Statistics fixtures do not refresh their dates on every run. Inactive sectors and occupied technicians are preserved, so some missing fixtures can be skipped. The script prints actual collection counts rather than assuming it added everything.

All site/technician positions use representative points from the unchanged Nador file. Nearby pending reports include Centre-ville; others are farther away within Nador. The fictitious maintenance descriptions, chronological histories and notes support demonstrations of discovery, assignment, lifecycle, notes, client isolation and statistics. The original polygons remain separate illustrative map data.

### What we tested

Seven initial statistics groups passed before the seed changes: the 3/2/60 result, isolation, period boundaries/creation-date selection, inactive sectors, null/zero handling, real leap dates and rejected invalid periods, role/authentication and empty results.

The eighth group exercises the real complete seed, checks the counts/statuses/positions and statistics example, and compares 0.1 km with 10 km searches. It also simulates upgrading the earlier six-site/ten-report dataset: the new fixtures are added while original edited records and notes stay unchanged. A further rerun preserves an edited statistics-site name, inactive sector and existing timestamps.

The full backend suite now has 53 groups. The standalone Phase 4 saved run has 15 requests and 20 assertions. All HTTP/database checks use real Express/MongoDB in disposable environments. They do not seed, clear or migrate your configured development database. The separate five lifecycle unit checks still use mocked model calls, as explained in Phase 3.

### Explain Phase 4 during the defense

> I take the client ID from authentication and filter their Nador reports by creation date. MongoDB groups them by sector, counts totals/completions, and averages only completed durations. Open reports contribute null to the average. I keep inactive sectors with historical reports, attach their names, and format the response. The seed preserves existing data and adds a same-sector 30/90-minute example plus one open report so I can verify 3/2/60.

Practise explaining why `$match` comes before `$group`, why open reports do not enter the average, why `null` differs from zero, why the end bound is the following midnight, and why rerunning the seed does not reset user edits.

## Phase 5: understand the React frontend

### The architecture in one picture

```mermaid
flowchart LR
    Browser[Browser URL] --> Router[App routes]
    Router --> Guard[ProtectedRoute checks session and role]
    Guard --> Layout[AppLayout: navigation and Outlet]
    Layout --> Page[Page: form or list]
    Page --> Service[Frontend service]
    Service --> Axios[Axios instance and JWT interceptor]
    Axios --> API[Existing Express API]
    API --> Database[(MongoDB)]
```

The frontend does not connect to MongoDB directly. It asks the existing backend. The backend still decides who may read or change each record. We did not change a backend endpoint for this phase.

### What belongs in each folder?

All paths below start in `frontend/`.

| File or folder | Job |
| --- | --- |
| `src/main.jsx` | Start React, BrowserRouter and AuthProvider |
| `src/App.jsx` | List browser routes and group them by client/technician role |
| `src/context/AuthContext.js` | Create the place where shared authentication information lives |
| `src/context/AuthProvider.jsx` | Hold the current user, restore login, log in and log out |
| `src/hooks/useAuth.js` | Read AuthContext with one short function |
| `src/services/api.js` | One Axios instance, JWT attachment, 401 handling and error wording |
| `src/services/authService.js` | Call `/auth/login` and `/auth/me` |
| `src/services/siteService.js` | Fetch owned sites, fetch active Nador sectors and create/update a site |
| `src/services/interventionService.js` | Fetch lists/details and create a report |
| `src/services/nador.js` | Read the unchanged GeoJSON once; share its codes, polygons and map center |
| `src/layouts/AppLayout.jsx` | Sidebar, account header, logout button, content slot and footer |
| `src/components/ProtectedRoute.jsx` | Wait for session checking; redirect missing or wrong-role users |
| `src/components/Feedback.jsx` | Reuse loading, error and success messages |
| `src/components/StatusBadge.jsx` | Display a colored status label |
| `src/components/statusLabels.js` | Shared status words and readable date formatting |
| `src/components/InterventionTable.jsx` | Reuse the same intervention rows on Overview and the list page |
| `src/components/NadorMap.jsx` | Draw boundaries, saved markers and the selected point; report map clicks to its parent |
| `src/pages/LoginPage.jsx` | Controlled email/password form and role-based redirection |
| `src/pages/ClientDashboard.jsx` | Load real sites/reports; show counts, recent reports and the map |
| `src/pages/TechnicianDashboard.jsx` | Show the authenticated technician's account; no mission controls |
| `src/pages/SitesPage.jsx` | Load owned sites and show their table/map |
| `src/pages/SiteFormPage.jsx` | Load form choices, detect a reported site, validate and save |
| `src/pages/InterventionsPage.jsx` | Load the connected client's reports with the chosen status filter |
| `src/pages/InterventionFormPage.jsx` | Select an owned active-sector site and submit a breakdown |
| `src/pages/InterventionDetailPage.jsx` | Read protected summary, dates, status, history and existing notes |
| `src/pages/MessagePage.jsx` | Reuse one simple screen for unauthorized and missing pages |
| `src/index.css`, `src/App.css` | Global defaults and the responsive blue/white interface |
| `index.html`, `.env.example` | Page metadata and public API URL example |
| `tests/phase5.spec.js`, `playwright.config.js` | Repeatable real-browser checks and browser configuration |
| `package.json`, `package-lock.json`, `eslint.config.js` | Browser-test command/dev dependency and Node globals for test files |

Only Playwright was added, as a development test dependency. Axios, React Router and React Leaflet already existed. There is no Redux, TanStack Query, new production dependency or new backend architecture. `.gitignore` excludes browser reports/screenshots. The root progress, README and both guides were updated; `frontend/README.md` now explains this app instead of the Vite template.

### Props: information passed to a child

In `ClientDashboard`, we render:

```jsx
<NadorMap sites={sites} />
<InterventionTable interventions={reports.slice(0, 4)} />
```

`sites` and `interventions` are props. Think of props as instructions and information handed to a smaller component. The map draws the sites it receives. The table shows the reports it receives. Neither needs to fetch those records again.

The site form also passes a function: `onPositionChange={selectPosition}`. When the map is clicked, the map calls that function with `[longitude, latitude]`. The parent form decides how to store the answer. This is how two small components cooperate without sharing hidden global variables.

### State and useState: a component's memory

In `InterventionsPage`:

```jsx
const [status, setStatus] = useState('')
```

`status` remembers the currently selected filter. `setStatus('terminee')` changes it. React then draws the page again using the new value. The empty string means all statuses.

In `SiteFormPage`, `form` remembers the name, address, sector, longitude and latitude. `loading` remembers whether initial data is still arriving. `saving` remembers whether the save request is in progress, so the button can be disabled. These values belong to that screen rather than the whole application.

### Controlled forms: React remembers what you type

The actual site form connects an input's value and change handler:

```jsx
<input name="name" value={form.name} onChange={changeField} />
```

`changeField` creates a new form object using `{ ...form, [event.target.name]: event.target.value }`. The `...form` part keeps the other answers. The computed field name changes only the answer you typed. React state is updated instead of changing the old object directly.

`handleSubmit` calls `event.preventDefault()` to stop the browser reloading the document. It checks blank text, calls the service, then navigates back with a success message. Required fields and coordinate min/max also use the browser's simple form validation. The backend validates again.

### useEffect: read data when a page opens or a filter changes

`SitesPage` calls `getSites()` in an Effect with `[]`. It loads that page's data when mounted. `InterventionsPage` uses `[status]`, so it fetches again whenever the selected status changes. The service sends `?status=terminee` when Completed is chosen.

The Effects use `let ignore = false` and set it to `true` in cleanup. If you leave a page or quickly change a filter, a previous reply must not overwrite the current screen. Cleanup tells the old request's callbacks to ignore their answer. This does not cancel the HTTP request; it prevents stale state updates. React's development StrictMode may run an Effect twice, which is why cleanup matters. These Effects read data; create/update requests happen only in submit handlers. See [React's Effect guide](https://react.dev/reference/react/useEffect).

### Context API and useAuth: share one login state

`AuthContext` is like one shared notice board. `AuthProvider` puts `{ user, loading, error, login, logout }` on it. `useAuth()` reads the board. The layout needs the user's name and logout function; the route guard needs the role; Login needs the login function. Passing these through every page as props would repeat work. [React Context](https://react.dev/learn/passing-data-deeply-with-context) provides them to the components below the provider.

The login flow is short:

1. `LoginPage.handleSubmit` calls Context's `login(email, password)`.
2. `loginRequest` calls the real `POST /api/auth/login`.
3. The provider saves the returned JWT under `geoassist-token` in localStorage and stores the returned user in React state.
4. Login redirects a client to `/client` or a technician to `/technicien`.
5. After a refresh, `restoreSession` calls `GET /api/auth/me` using the saved token. The frontend does not trust a role typed into localStorage.
6. `logout` removes the token and clears the user. The route guard then returns the login page.

localStorage survives a refresh; React state does not. This is why we use the token to ask the server for the user again. No frontend secret or database password is stored in this code.

### Axios instance and interceptors: one messenger

`api.js` creates one messenger with a backend base URL and a 15-second timeout. `siteService.getSites()` only needs to call `api.get('/sites')`; it does not repeat the server address.

Before each request, the request interceptor reads the saved token and adds `Authorization: Bearer <token>`. Imagine putting your entry pass on every envelope automatically. If a protected request returns 401, the response interceptor sends a `session-expired` browser event; the provider hears it and logs out. Invalid credentials on `/auth/login` stay as a login-form error. Interceptors are supported directly by [Axios](https://axios-http.com/docs/interceptors).

`errorMessage` displays the backend's safe `message` when present. If there is no server response, it explains that the server cannot be reached. Services return `response.data`, so pages receive the JSON rather than the entire Axios response wrapper.

### React Router, Layout and Outlet: an address and a content slot

`BrowserRouter` watches the browser URL. `Routes` selects a matching `Route` from `App.jsx`. `Link` navigates without asking the server for an entirely new document. `NavLink` also knows when its navigation item is active.

There are two nested Outlet slots:

- `ProtectedRoute` renders its `Outlet` only after a valid session and correct role are known.
- `AppLayout` keeps the sidebar and header visible, then renders the matched page in its `Outlet` inside `<main>`.

For `/client/sites`, the result is: client guard → shared layout → SitesPage. `useNavigate` moves to another route after a successful save. `useParams` reads the `:id` portion of a detail/edit URL. `useLocation` reads the success message passed with navigation. [React Router's routing guide](https://reactrouter.com/7.18.7/start/declarative/routing) explains nested routes and Outlet.

The guard redirects a missing session to Login and a wrong role to Unauthorized. It is a navigation helper. The backend checks the JWT, role and record ownership on every protected API request even if someone bypasses the screen.

### The site lock and trusted reporting

`SiteFormPage.loadForm` reads owned sites, active sectors and owned interventions. If an intervention already references the edited site, `locked` is true. Sector/coordinate controls are disabled and map clicks stop selecting. Saving sends only name/address for that locked site.

A stale form can still happen: someone reports the site after you open an unlocked form. We display the backend's 409 instead of pretending the change succeeded. The real transaction rule from Phase 1 remains the final protection. `loadedFor` also ensures a previous site's form is not shown as a new route's editable data before its own loading finishes.

`InterventionFormPage` sends only title, description and site ID. It never lets a client choose a different owner, creation date, position or initial status. The server copies those trusted values. The detail page uses the protected API rather than finding reports in a hardcoded list. Completed history/notes remain readable, but no new note-writing interface is part of Phase 5.

### The Nador map: positions in and clicks out

`services/nador.js` reads the existing source file. Active sector choices are filtered using its 13 exact codes, so preserved legacy sectors do not become new Nador choices. Existing user records are not deleted or relocated.

`NadorMap` receives saved sites and draws blue `CircleMarker` points. It receives `position` and draws an orange selected point. `MapClick` uses `useMapEvents` to receive a click and call the parent's handler. Remember the swap: Leaflet gives `lng` and `lat`, the form stores `[lng, lat]`, and the map renders a Point using `[coordinates[1], coordinates[0]]`. Choosing a sector is separate from selecting a point; illustrative polygons are not treated as an official city geofence.

### What the checks prove

The backend baseline passed all 53 groups before UI work. The final 11 browser tests run the real API and real seed against a temporary MongoDB replica set. They cover authentication/role routes, session restore/logout, site creation/editing/map clicks, locked geography, concurrent first-report conflicts, breakdown creation, all status filters, protected details/history/notes, bad inputs and responsive layout.

One test deliberately intercepts requests to exercise loading, empty and network-error messages; a login failure test also aborts its request. These are UI failure simulations, not successful live API responses. Desktop/mobile screenshots were inspected, and the map test checked 13 polygons plus saved markers. The configured development database is not touched. Browser output is temporary and ignored by Git. Passing these cases is evidence for this phase; it is not proof of every possible production/browser/network situation.

### Explain Phase 5 during the defense

Practice this in your own words:

> React remembers form answers with useState and reads server data with useEffect. Context shares the authenticated user. Axios attaches the JWT before API requests. React Router chooses the page, while Outlet puts it inside the shared layout. The backend still protects records and locks a site's geography after its first report. The map uses our unchanged Nador GeoJSON and swaps longitude/latitude only when passing positions to Leaflet.

Phase 5 is intentionally partial: full technician controls, statistics screens and later features are not included. Phase 6 has not started.

## Maintaining this guide

For every later authorized phase, append: the feature's purpose, the files changed, a request walkthrough, important code explained simply, permissions/business rules, tests actually run and remaining limitations. Refresh the progress estimate using the same rubric and keep the testing guide in sync.
