# GeoAssist: test it one small step at a time

This guide covers the existing backend foundation and Phases 1–5. You do not need to understand all the code yet. Follow the steps in order, and compare what you see with the expected result.

We will add a new section here after each future phase you authorize. Keep the older sections: they help us check that new work did not break older work.

## 1. What are we testing?

An endpoint is an address where the backend accepts a request. Think of it as asking a question or handing in a form.

- `GET` asks to see something.
- `POST` asks to create something or log in.
- `PATCH` asks to change part of something.
- The response contains a number called the HTTP status and usually JSON, which is structured text.

| Status | Simple meaning |
| --- | --- |
| 200 | Your request worked |
| 201 | Something was created |
| 400 | Some input is wrong or missing |
| 401 | You need a valid login token |
| 403 | Your account cannot do this |
| 404 | This record is missing or hidden from you |
| 409 | Your change conflicts with a business rule |
| 503 | The database setup does not support this operation |

A rejected request can be a successful test. If someone tries to read another client's report, seeing 404 is the correct result.

## 2. First, run the automatic checks

Open PowerShell in your project folder. Run:

```powershell
cd C:\Users\LENOVO\Desktop\Geoassist\backend
npm ci
npm test
```

`npm ci` installs the packages listed in the lock file. You normally need it only after cloning or when dependencies change.

Expected: `tests 53`, `pass 53`, `fail 0`, and `skipped 0` at the end. These are 53 groups containing many checks, including earlier regressions, lifecycle/concurrency tests, statistics and complete seed checks.

The tests start their own real MongoDB on unused ports. You do not need to start your normal backend or seed your normal database first. They use temporary data, then clean it up. Your development database is not their target.

If the test says it cannot find `mongod`, locate your MongoDB server executable. On this computer, you can use:

```powershell
$env:MONGOD_PATH = 'C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe'
npm test
```

Use the path that exists on your own computer if it differs.

For another set of saved endpoint checks, with the Postman CLI installed:

```powershell
npm run test:postman
```

Expected: 9 requests, 12 assertions, 0 failures, and the command finishes successfully. An assertion is one thing the test checks. This command also starts its own temporary database and API. You do not need to log into Postman for this local run; its signed-out notice alone is not a test failure.

For the frontend:

```powershell
cd C:\Users\LENOVO\Desktop\Geoassist\frontend
npm ci
npm run lint
npm run build
```

Expected: no lint errors and a successful build. Phase 5 adds real login, site and reporting screens; their browser checks are explained at the end of this guide. A bundle-size warning is an advisory, not a build failure.

## 3. Prepare for testing requests yourself

Use the Postman desktop app to send requests manually. This is separate from the automatic command above.

You need a running backend and a database that supports transactions. A transaction means related database actions succeed together or are undone together. Atlas supports this; a local standalone MongoDB does not.

If you already use Atlas or a working replica set, configure its URI in `backend/.env` and continue to Step 4.

For a separate local database, open a terminal at the project root and run:

```powershell
New-Item -ItemType Directory -Force .data/rs0
mongod --dbpath .data/rs0 --replSet rs0 --port 27018 --bind_ip 127.0.0.1
```

Leave that terminal open. This starts a separate database on port 27018. It does not copy data from your older database.

Open another terminal. With MongoDB Shell installed, run:

```powershell
mongosh "mongodb://127.0.0.1:27018/?directConnection=true"
```

Inside the MongoDB shell, paste this once:

```javascript
rs.initiate({
  _id: "rs0",
  members: [{ _id: 0, host: "127.0.0.1:27018" }]
})
```

Wait for the replica set to have a primary. You can check with `db.hello().isWritablePrimary`: it should return `true`. If this database was already initialized, you do not need to initialize it again.

In `backend/.env`, configure:

```dotenv
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27018/geoassist?replicaSet=rs0
JWT_SECRET=replace-this-example-with-your-own-long-random-value
```

Now open a terminal in `backend`:

```powershell
npm run seed
npm run dev
```

In a new database the seed adds 4 demo users, 13 Nador sectors, 7 sites and 13 interventions. Leave the backend running. If you already changed a demo account's password, use that password: rerunning the seed does not reset it. It also keeps edited records and existing sector activation settings. Some new fixtures may be skipped if a sector is inactive or a technician already has an active mission.

Older data is not deleted or moved. If you seeded an older version before, you may still see legacy records. For this guide, choose Nador sectors with codes beginning `NDR-AREA-`. Seeded sites already have reports, so create a new site in Step 5 before testing whether its position can change.

## 4. Set up your Postman notebook

Create a collection called `GeoAssist manual tests`. Add these collection variables, initially empty except for `baseUrl`:

| Variable | Value to put there |
| --- | --- |
| `baseUrl` | `http://localhost:5000` |
| `client1Token` | Token returned when client 1 logs in |
| `client2Token` | Token returned when client 2 logs in |
| `tech1Token` | Token returned when technician 1 logs in |
| `secteurId` | An active sector's `_id` |
| `otherSecteurId` | A different active sector's `_id` |
| `siteId` | The site you create below |
| `interventionId` | The intervention you create below |

`{{siteId}}` means "use the value saved in the siteId variable." Copy the actual ID into the variable without quotation marks. IDs come from your responses; do not make them up.

For every request with a JSON body, choose Body -> raw -> JSON in Postman. For protected requests, choose Authorization -> Bearer Token and enter the token variable shown below. Postman adds the `Authorization: Bearer ...` header for you.

Keep the three tokens in different variables. This prevents accidentally testing two accounts with the same token.

## 5. Check the existing foundation

### A. Is the API awake?

Send `GET {{baseUrl}}/api/health`, with no token.

Expected: 200 and `"message": "GeoAssist API is running"`.

### B. Log in as client 1

Send `POST {{baseUrl}}/api/auth/login`, with no token and this body:

```json
{
  "email": "client1@geoassist.ma",
  "password": "Demo123456!"
}
```

Expected: 200, a `token`, and a `user` with role `client`. Save `token` as `client1Token`. The password should not appear in the response.

Send the same request with a wrong password. Expected: 401. Send it with `{}` as the body. Expected: 400.

Repeat the valid login for `client2@geoassist.ma` and `tech1@geoassist.ma`, using the same initial demo password. Save their tokens as `client2Token` and `tech1Token`.

### C. Check your identity

Send `GET {{baseUrl}}/api/auth/me`, using `{{client1Token}}`.

Expected: 200, client 1's email, and no password. Remove authorization and resend: expected 401. Restore client 1's authorization afterward.

### D. Choose a sector

Send `GET {{baseUrl}}/api/secteurs?active=true`, using `{{client1Token}}`.

Expected: 200 and an array of active sectors. Use `NDR-AREA-001` (Atalayoun) for `secteurId`, and a different active Nador sector for `otherSecteurId`. In a fresh database all 13 are present. This guide's example coordinates come from the supplied Atalayoun representative point.

Try `GET {{baseUrl}}/api/secteurs?active=banana`. Expected: 400.

### E. Create your site

Send `POST {{baseUrl}}/api/sites`, using `{{client1Token}}`:

```json
{
  "name": "My test shop",
  "address": "Nador",
  "secteur": "{{secteurId}}",
  "location": {
    "type": "Point",
    "coordinates": [-2.9066678, 35.211686]
  }
}
```

Expected: 201. Save `_id` as `siteId`. Notice the server filled in `client` without you sending it.

Send `GET {{baseUrl}}/api/sites` with client 1's token: your site appears. Repeat with client 2's token: client 1's site must not appear. Client 2 may have other sites from earlier tests.

Before creating an intervention, try changing this site's location with `PATCH {{baseUrl}}/api/sites/{{siteId}}`, using client 1's token:

```json
{
  "location": {
    "type": "Point",
    "coordinates": [-2.9066, 35.2117]
  }
}
```

Expected: 200. Remember this new position; the intervention will copy it.

## 6. Phase 1: report a breakdown

Send `POST {{baseUrl}}/api/interventions`, using `{{client1Token}}`:

```json
{
  "title": "Broken pump",
  "description": "Water is leaking near the entrance.",
  "site": "{{siteId}}"
}
```

Expected: 201. Save `_id` as `interventionId`. Check the response:

- `client` belongs to client 1.
- `site` equals your `siteId`.
- `secteur` equals your site's sector.
- `location.coordinates` is `[-2.9066, 35.2117]`, the site's latest saved position.
- `status` is `a_prendre_en_charge`.
- `technician` is `null` because nobody is assigned yet.
- `createdAt` contains a date.
- `history` contains one entry with that status, client 1's ID as `actor`, and a date.

### Try requests that should be refused

Use the same POST address and change one thing at a time. Restore the valid body between checks.

| Change | Token | Expected |
| --- | --- | --- |
| Remove `title` | Client 1 | 400 |
| Make `description` just spaces | Client 1 | 400 |
| Replace the site ID with `hello` | Client 1 | 400 |
| Add `"status": "terminee"` | Client 1 | 400 |
| Add `"client": "someone-else"` | Client 1 | 400 |
| Send the valid body for client 1's site | Client 2 | 403 |
| Send the valid body | Technician 1 | 403 |
| Send the valid body without authorization | None | 401 |

The backend tests also cover nonexistent sites and inactive sectors. There is no sector-deactivation endpoint in this phase; you do not need to edit database records to complete this guide.

## 7. Phase 1: list and filter your reports

Use `{{client1Token}}` for these GET requests:

```text
{{baseUrl}}/api/interventions
{{baseUrl}}/api/interventions?status=a_prendre_en_charge
{{baseUrl}}/api/interventions?secteur={{secteurId}}
{{baseUrl}}/api/interventions?status=a_prendre_en_charge&secteur={{secteurId}}
```

Expected: 200 and an array. Your new report should appear in each result. In the last request, every result must match both the status AND the sector. Older reports may also match.

Try `?status=banana`: expected 400. Try `?secteur=hello`: expected 400.

Repeat the unfiltered GET with client 2's token. Expected: 200, but client 1's report is absent.

Repeat with technician 1's token. Expected: only their assigned interventions. The Nador seed supplies example assignments, so this may contain demo missions. Your new unassigned report must not appear until that technician accepts it using the Phase 3 endpoint explained below.

## 8. Phase 1: protect the details

Send `GET {{baseUrl}}/api/interventions/{{interventionId}}`:

| Authorization | Expected |
| --- | --- |
| Client 1 token | 200, with site information, sector, notes and history |
| Client 2 token | 404 |
| Technician 1 token, not assigned | 404 |
| No token | 401 |

404 deliberately hides another person's report. The API does not tell strangers that the record exists.

With client 1's token, try `GET {{baseUrl}}/api/interventions/hello`: expected 400 because `hello` is not a valid MongoDB ID.

## 9. Phase 1: check that the site is now frozen

Send `PATCH {{baseUrl}}/api/sites/{{siteId}}` with client 1's token:

```json
{
  "location": {
    "type": "Point",
    "coordinates": [0, 0]
  }
}
```

Expected: 409. Now try this body:

```json
{ "secteur": "{{otherSecteurId}}" }
```

Expected: 409. You must use a DIFFERENT sector; sending the current sector is allowed because nothing changes.

Finally, try:

```json
{
  "name": "My renamed shop",
  "address": "An updated street address"
}
```

Expected: 200. Name and address remain editable. Retrieve the intervention again: the site's displayed name is updated, while the intervention's saved coordinates and sector stay the same.

## 10. What about two people clicking at the same time?

Clicking Send twice by hand is not a reliable concurrency test. Run `npm test` instead. Its concurrency test runs 12 rounds, each sending two reports and one site edit at the same time. It checks the stored site and both reports afterward.

Both reports should succeed. The edit can succeed if it happens first, or return 409 if a report happens first. Either outcome is valid; the saved positions/sectors must agree.

## 11. If something goes wrong

| What you see | What to check |
| --- | --- |
| Connection refused / could not send | Is the backend running? Does `baseUrl` match its port? |
| MongoDB connection error | Is MongoDB running? Does `.env` point to the correct server? |
| 503 mentioning replica set | Follow Step 3 or use Atlas; a standalone database is insufficient |
| 401 | Log in again, save the new token and use the correct variable |
| 403 | Check the account's role and who owns the site |
| 404 on details | Check the report ID and whether this account is a participant |
| 400 | Check JSON spelling, required fields and real IDs |
| 409 when moving a site | Has it already received a report? Use a new site to test moving before reporting |
| `[]` | This account has no records matching that request; an empty array can be correct |
| `mongosh` not found | Install MongoDB Shell for manual local setup, or use an existing transaction-capable database |

Record the request, account, expected status and actual status when reporting a problem. Do not share real passwords or tokens.

## 12. Your Phase 1 checklist

- [ ] Automatic backend checks pass.
- [ ] Saved Postman checks pass.
- [ ] Client 1 can create a site and report a breakdown.
- [ ] Missing and invalid fields are refused.
- [ ] Client 2 cannot see client 1's report or report on their site.
- [ ] Filters work together.
- [ ] Unassigned technicians cannot read the report's details.
- [ ] Location and sector freeze after reporting.
- [ ] Site name and address remain editable.

Passing these checks verifies the tested Phase 1 behavior. It does not mean the whole application is finished. Phases 2–4 below cover search, lifecycle/notes and statistics. Product workflow screens still come later.

## Nador update: check the geographical preview

Run `npm run dev` from `frontend/` and open the local address it prints. At the top, you should see "Les 13 secteurs de Nador", a map centered on Nador and a note saying the boundaries are illustrative and not officially verified.

Check that polygons appear over the map, the list contains all 13 codes/French names, and Arabic names are preserved. Hover over a polygon: its tooltip shows its French name, Arabic name and code. Use + and - to zoom. The basemap needs an internet connection to load OpenStreetMap tiles; polygons are bundled with the application.

The starter content is still below the map. This update adds a reference preview only; it does not start the next phase or add search/assignment screens.

The backend tests independently check that every supplied representative point lies inside its polygon and outside its holes. This verifies demo placement relative to the file, not whether the boundaries match official administrative limits. The preservation test edits temporary records, reruns the seed, and confirms existing values and timestamps remain unchanged.

## Phase 2: technician position, availability and nearby search

### A. Run the new automatic endpoint demonstration first

In a PowerShell terminal inside `backend`, run:

```powershell
npm run test:postman:phase2
```

Expected: **19 requests, 23 assertions, 0 failures** and a successful exit. It logs in, switches availability, saves a Nador position, searches, and checks requests that should be refused. To run both saved collections:

```powershell
npm run test:postman -- phase1 phase2
```

These commands use a separate temporary database. The Phase 2 runner creates an extra unassigned technician there, called `search@geoassist.test`. This account is only a test fixture: it is not added to your normal seed or development database. The temporary server closes when the command finishes.

Important: the normal seed's two technicians already have active demo missions. They should receive 409 when searching while busy, even after turning availability on. We keep those missions. The automatic run proves successful searching using its unassigned test account, without deleting or resetting your data.

### B. Log in as a technician for manual requests

Use the running development backend from the earlier setup. Send `POST {{baseUrl}}/api/auth/login` with:

```json
{
  "email": "tech1@geoassist.ma",
  "password": "Demo123456!"
}
```

Save its token as `tech1Token`. Use Authorization -> Bearer Token -> `{{tech1Token}}` for the following requests. Use your actual password if it was changed earlier.

### C. Change availability

Send `PATCH {{baseUrl}}/api/techniciens/me/disponibilite`:

```json
{ "available": true }
```

Expected: 200 and `{ "available": true }`. Change `true` to `false` and resend. Expected: 200 and `{ "available": false }`.

Quotation marks matter: `{ "available": "true" }` should give 400 because `"true"` is text, while `true` is a boolean. `{}`, `{ "available": 1 }` and `{ "available": null }` also give 400. Adding `userId`, `role` or other top-level fields gives 400.

Check `GET {{baseUrl}}/api/interventions` with the technician token before and after toggling availability. Their existing missions, statuses and histories should stay the same. Their availability preference does not cancel a mission.

Try the availability PATCH using client 1's token: expected 403. Remove authorization: expected 401.

### D. Save a Nador position

Send `PATCH {{baseUrl}}/api/techniciens/me/position`:

```json
{
  "location": {
    "type": "Point",
    "coordinates": [-2.9273164, 35.1778755]
  }
}
```

These values come from the supplied Centre-ville representative point: longitude first, latitude second. Expected: 200, the same point, and `positionUpdatedAt` with a server date. You do not send the date. `GET /api/auth/me` can show the saved profile values.

Change one thing at a time and resend:

| Change | Expected |
| --- | --- |
| Use `"type": "Polygon"` instead of `Point` | 400 |
| Use one or three coordinates | 400 |
| Use `[181, 35.1778755]` | 400: invalid longitude |
| Use `[-2.9273164, 91]` | 400: invalid latitude |
| Put quotation marks around a coordinate | 400: coordinates must be numbers |
| Use `null` for a coordinate | 400 |
| Add a top-level `positionUpdatedAt` or `userId` | 400 |
| Use a client token | 403 |
| Remove authorization | 401 |

After a rejected request, retrieve `/api/auth/me` again. The last valid point and its date should not have been replaced. The automated tests verify this too.

### E. Search nearby

Turn availability on again. Send:

```text
GET {{baseUrl}}/api/interventions/proches?radius=10
```

The radius is 10 kilometers. If this account still has a seeded active mission, expected: **409**, with an active-mission message. That is the busy-account rule working, not an endpoint failure.

For a successful manual result you need an existing technician with no active mission, a saved position and availability true. If you do not have one yet, use the automatic demonstration in part A or finish a demo mission using the Phase 3 steps below. Do not delete real missions to force a successful search.

For an eligible technician, expected: 200 and an array of at most five nearest reports. Each item has only:

```json
{
  "_id": "<intervention ID from your database>",
  "title": "<report title>",
  "siteName": "<site name>",
  "secteur": {
    "_id": "<sector ID>",
    "code": "NDR-AREA-007",
    "label": "Centre-ville"
  },
  "distanceKm": 0.73
}
```

This is an example of the shape, not a promised record or distance. Actual records depend on the database and technician position. Distances should increase down the array, and none should exceed the radius. `[]` means no matching reports were found. There should be no client details, address, description, coordinates, notes or history.

Try requesting full details of a discovered, unassigned report using the same technician token: `GET /api/interventions/<its ID>`. Expected: 404. Seeing a limited discovery result does not mean you are assigned to it.

### F. Check rejected search requests

| Situation | Expected |
| --- | --- |
| No `radius` parameter | 400 |
| `radius=hello`, `0`, `0.09` or `50.01` | 400 |
| `radius=10&radius=20` | 400 |
| `radius=Infinity`, `1e1`, `0x10` or a blank value | 400 |
| Valid radius but availability false | 409 |
| Valid radius, availability true, no saved position | 409 |
| Valid radius and position, availability true, active mission | 409 |
| Client token | 403 |
| Missing or invalid token | 401 |

`0.1` and `50` are valid radius boundaries. An ineligible technician can still receive 409 with those valid values. The automatic checks use eligible technicians to verify both boundaries actually search successfully.

### G. What the backend test does with Nador data

`npm test` creates open reports at all 13 supplied representative points, in reverse distance order. It searches using radii 0.1, 0.5, 1, 2, 10 and 50 km. It independently computes expected spherical distances, checks which records fit, verifies nearest-first ordering and the five-result limit, and checks the exact response fields. It also checks that non-pending, assigned and legacy-sector records are absent.

The tests cover unavailable, missing-position and both busy statuses without changing development data. They verify that completed missions do not block searching and that existing open reports in inactive Nador sectors remain discoverable.

Phase 2 checklist:

- [ ] Availability accepts only booleans and does not change a mission.
- [ ] Position and its server date save together; bad points are rejected.
- [ ] Only technicians can use these endpoints.
- [ ] Valid radius boundaries work; invalid radius values are rejected.
- [ ] Unavailable, positionless and busy technicians cannot search.
- [ ] Eligible searches return at most five nearby records with limited fields.
- [ ] Full intervention details remain protected.
- [ ] Phase 1 regression checks still pass.

## Phase 3: accept, start, finish and add notes

### A. Run the automatic demonstration

From `backend`, run:

```powershell
npm run test:postman:phase3
```

Expected: **30 requests, 38 assertions, 0 failures** and a successful exit. This creates a temporary database, seeds Nador records and adds one unassigned test technician. It demonstrates assignment, notes, invalid requests, starting, finishing, closed-journal access and accepting a next mission.

For the full saved HTTP regression run:

```powershell
npm run test:postman -- phase1 phase2 phase3
```

For the real race tests plus unit checks:

```powershell
npm test
```

The automatic commands use disposable databases. The manual steps below use your configured development database and change the demo records you choose.

### B. Prepare your manual accounts and site

Log in again as client 1 and technician 1 if their tokens expired. Keep using `client1Token` and `tech1Token` from the earlier guide. Set up `siteId` using the earlier site creation steps if you have not done so.

The earlier site example is in Atalayoun. For this walkthrough, save the technician's Centre-ville position through `PATCH /api/techniciens/me/position`:

```json
{
  "location": {
    "type": "Point",
    "coordinates": [-2.9273164, 35.1778755]
  }
}
```

Use the technician token. Expected: 200. We will accept using a radius of 10 km. Coordinates still come from the supplied Nador reference.

### C. If technician 1 is already busy, finish their existing demo mission

Send `GET {{baseUrl}}/api/interventions` with `tech1Token`. Find the mission whose status is `affectee` or `en_cours`. There can be at most one active mission. Save that `_id` as a separate variable `existingMissionId`.

If it is `affectee`, send `PATCH {{baseUrl}}/api/interventions/{{existingMissionId}}/statut`:

```json
{ "status": "en_cours" }
```

Expected: 200. If it was already `en_cours`, skip this start request. Now finish it using the same address:

```json
{ "status": "terminee" }
```

Expected: 200, with `closedAt` filled in. Use the technician who is actually assigned. Do not choose an already completed mission or another technician's ID.

Nothing has been deleted: the completed mission remains in the list and its journal remains readable. If there was no active mission, continue directly to the next step.

### D. Create a fresh report as client 1

Use `client1Token` with `POST {{baseUrl}}/api/interventions`:

```json
{
  "title": "Phase 3 pump failure",
  "description": "A fictitious problem for the Nador demonstration.",
  "site": "{{siteId}}"
}
```

Expected: 201. Save this new report's `_id` as `phase3Id`. We use a new report so earlier tests do not affect its status/history.

The owner may already add a note while the report is waiting. Send `POST {{baseUrl}}/api/interventions/{{phase3Id}}/notes` with client 1's token:

```json
{ "text": "The pump is leaking near the entrance." }
```

Expected: 201. The returned note has client 1's ID and a server date. You did not supply either.

### E. Accept as technician 1

Set availability with `PATCH {{baseUrl}}/api/techniciens/me/disponibilite`, using `tech1Token`:

```json
{ "available": true }
```

Now send `PATCH {{baseUrl}}/api/interventions/{{phase3Id}}/prise-en-charge`:

```json
{ "radius": 10 }
```

Expected: 200. The intervention now has technician 1's ID, status `affectee`, and two history entries: creation then assignment. Its existing client note stays there.

Here `radius` is a JSON number. `{ "radius": "10" }` should give 400. This differs from GET URLs, where `radius=10` arrives as text.

Repeat the same acceptance: expected 409. There must still be only one assignment entry. Try with a client token: expected 403.

If the intervention is farther away than the chosen radius, acceptance gives 409 even when it is still pending. For example, the supplied Atalayoun site is more than 0.1 km from the Centre-ville point. The automatic tests cover this case without depending on which site you chose manually.

### F. Try to finish too early

Using the assigned technician token, send `PATCH {{baseUrl}}/api/interventions/{{phase3Id}}/statut`:

```json
{ "status": "terminee" }
```

Expected: **409**, because the mission is only assigned. Its status/history must not change. You must start first.

### G. Add an assigned technician note

Send `POST {{baseUrl}}/api/interventions/{{phase3Id}}/notes`, using technician 1's token:

```json
{ "text": "I have inspected the pump." }
```

Expected: 201. This note's author is the assigned technician. Client 2 and unassigned technician 2 must get 404 if they try to add a note to this report.

Try empty text, spaces only, a number, or more than 1000 characters: expected 400. Text of exactly 1 or 1000 characters is allowed. Extra fields such as `author` and `date` give 400. Surrounding whitespace is trimmed before the length check.

### H. Start, then finish

Send the status PATCH with:

```json
{ "status": "en_cours" }
```

Expected: 200. Repeat it: expected 409, without another start entry.

You can optionally switch technician availability to false now. It does not interrupt the current mission. Finish using:

```json
{ "status": "terminee" }
```

Expected: 200. Check these things:

- The status is `terminee`.
- `closedAt` equals the final history entry's date.
- History statuses are `a_prendre_en_charge`, `affectee`, `en_cours`, `terminee`, once each.
- Transition actors are the assigned technician.
- Existing notes remain present.
- Availability has the same value it had before finishing; completion does not switch it for you.

Repeating completion or trying `en_cours` again should give 409. There is no reopening action.

### I. Check the closed journal and the next mission

Use `GET {{baseUrl}}/api/interventions/{{phase3Id}}` as client 1 and as assigned technician 1. Both should receive 200 with the notes and full history. Client 2 or unassigned technician 2 should receive 404.

Try adding another note as either participant after closure: expected 409. The notes must not change.

Create another pending report as client 1. If technician 1 is still unavailable, acceptance should give 409. Switch availability to true and accept the next report with a valid radius. Expected: 200. The completed mission no longer occupies the one-active-mission slot.

### J. How do we test simultaneous requests?

Use `npm test`; clicking quickly by hand is not a reliable race test. The Phase 3 integration suite checks:

| Race | Repeated check |
| --- | --- |
| Two technicians claim one report | 10 rounds: one 200, one 409, one assignment entry |
| One technician claims two reports | 10 rounds: one 200, one 409; loser stays pending without extra history |
| Duplicate starts and duplicate finishes | 10 rounds: each transition succeeds once |
| Two participants append notes | 20 simultaneous appends, all retained |
| Notes race against closure | 20 rounds: a note can win before closure or return 409; new attempts after closure always fail |

The suite also attempts a direct second active assignment to verify MongoDB's partial unique index independently, and checks that its rejected write leaves the losing document unchanged.

Phase 3 checklist:

- [ ] An eligible technician can accept a nearby Nador report.
- [ ] Busy, unavailable, positionless or out-of-radius acceptance is refused.
- [ ] Only one assignment wins each conflict, with one history entry.
- [ ] Only the assignee can start/finish; skipping and reopening fail.
- [ ] Completion saves its date and frees the active slot without changing availability.
- [ ] Only participants add valid notes while open.
- [ ] Closure prevents late notes, including concurrent attempts.
- [ ] Participants can still read notes/history after completion.
- [ ] Earlier phases and the five focused unit tests pass.

## Phase 4: client statistics and the complete Nador seed

### A. Run the new checks automatically

From a terminal inside `backend`, run:

```powershell
npm run test:postman:phase4
```

Expected: **15 requests, 20 assertions, 0 failures** and a successful exit. The command creates a temporary database, seeds the complete Nador example, finds its stored creation date and checks the statistics through real HTTP requests.

For all saved endpoint demonstrations:

```powershell
npm run test:postman -- phase1 phase2 phase3 phase4
```

For all automatic backend groups, including the date-boundary and seed-preservation tests, run `npm test`.

### B. Add missing demo records to your development database

Make sure your configured database supports transactions, as explained earlier. From `backend`, run:

```powershell
npm run seed
```

This inserts missing demo records. It does not delete old records, reset passwords or overwrite edited names, statuses, notes or dates. The original six-site/ten-report IDs remain; Phase 4 adds one site and three reports. In a clean database you should have at least:

| Kind | Fresh seed count |
| --- | --- |
| Clients | 2 |
| Technicians | 2 |
| Nador sectors | 13 |
| Sites | 7 |
| Interventions | 13 |

The script prints actual collection totals. Older/custom records may make the numbers higher. Inactive sectors and already-busy technicians can make missing fixtures be skipped; the seed does not undo those settings.

### C. Log in as client 1

Use the earlier login request with `client1@geoassist.ma` and the initial demo password `Demo123456!` (or its current password if you changed it). Save the token as `client1Token` and use it as the Bearer token.

Send:

```text
GET {{baseUrl}}/api/statistiques/secteurs
```

Expected: 200 and an array. This means all creation dates, because we did not supply a period. Each row represents one sector that has your reports.

### D. Find the statistics example's date

Send `GET {{baseUrl}}/api/secteurs`. Find `NDR-AREA-008`, whose French name is `Quartier administratif`. Save its `_id` as `statsSectorId`.

Now send:

```text
GET {{baseUrl}}/api/interventions?secteur={{statsSectorId}}
```

The fresh seed has three client 1 examples there: two completed pump repairs and one open electrical check. Copy the `YYYY-MM-DD` part of one example's `createdAt` into a variable called `statsDate`.

Do not assume it is always today's date minus two days. The date was chosen when the sample was first inserted, and later seed runs preserve it.

### E. Request the selected period

Send:

```text
GET {{baseUrl}}/api/statistiques/secteurs?startDate={{statsDate}}&endDate={{statsDate}}
```

Expected: 200. Find the `NDR-AREA-008` row. In the unchanged demo example it should have this shape:

```json
{
  "secteur": {
    "_id": "<your sector ID>",
    "code": "NDR-AREA-008",
    "label": "Quartier administratif"
  },
  "total": 3,
  "completed": 2,
  "averageResolutionMinutes": 60
}
```

Why 60? Add the two completed durations: 30 + 90 = 120. Divide by the two completed reports: 120 / 2 = 60. The open report is counted in the total, but does not enter the average.

Other sectors can appear in the response too. If you added your own reports in this sector/day or changed a sample, the totals may differ. The automatic run uses a clean temporary database for the exact expected values.

### F. Check an open-only sector

The fresh seed gives client 1 an active report in `NDR-AREA-010` (Aarid). In all-time statistics, its `completed` count is 0 and its `averageResolutionMinutes` is `null`, unless you have since completed it or added other reports.

`null` means there is no completed duration to average. It is different from `0`, which means an actual zero-duration average. The automatic tests verify both cases.

### G. Try requests that should fail

| Request/change | Expected |
| --- | --- |
| Supply only `startDate` or only `endDate` | 400 |
| `startDate=2026-02-30&endDate=2026-03-01` | 400: February 30 is not real |
| A start date after the end date | 400 |
| Use `20-11-2026` or a full timestamp instead of `YYYY-MM-DD` | 400 |
| Repeat `startDate` or `endDate` in the URL | 400 |
| Add a `client` or another unknown query field | 400 |
| Use a technician token | 403 |
| Remove the token or use an invalid token | 401 |

The server always gets the client ID from authentication. You cannot ask it for another client's statistics by supplying an ID.

### H. Check isolation, empty periods and date rules

Use client 2's token with the same period. Client 1's statistics example must not be included. Client 2 can have their own results, so an empty array is not required in every database.

Try a period with no reports, such as `startDate=1900-01-01&endDate=1900-01-31`. Expected: 200 and `[]` for the supplied seed. Sectors without matching records are omitted; the endpoint does not return 13 empty rows.

Both selected calendar days are inclusive in **UTC**. For one selected day, a report at 00:00:00 is included and one at 23:59:59.999 is also included. Midnight of the following day is excluded. We filter by `createdAt`, not `closedAt`. A report created that day and completed later still contributes its full resolution time if it is now completed.

The automatic tests cover these exact boundaries, valid/invalid leap days, inactive sectors and legacy completed records missing a closure date. There is no sector-deactivation API in this project, so you do not need to edit your real sector settings to exercise that check.

### I. Check the complete seed safely

The automated seed checks verify all 13 codes/French labels against the supplied file, all four statuses, seven sites and thirteen interventions, correct Point copies/history dates, and the 3/2/60 statistics row.

They use an unassigned test technician at the Centre-ville point: a 0.1 km search finds the center report, while a 10 km search includes more distant Nador reports. The normal seeded technicians still start unavailable and have sample active missions; use the Phase 3 steps to finish a demo mission before searching with one of them.

The preservation test edits the statistics site's name, disables its sector and reruns the seed inside a temporary database. It confirms existing values and timestamps did not change, and the inactive sector's existing statistics are still returned.

Phase 4 checklist:

- [ ] Only authenticated clients can read statistics.
- [ ] Each client sees only their own records.
- [ ] Periods use creation dates and validate real calendar days.
- [ ] Two completions lasting 30/90 minutes plus one open give 3/2/60.
- [ ] Open-only sectors give a null average; inactive sectors stay included.
- [ ] Empty periods return an empty array.
- [ ] The fresh seed meets all minimum counts and uses Nador Points.
- [ ] Repeated seeds preserve existing records.
- [ ] All earlier regression checks still pass.

## Phase 5: the real React screens

### A. Let the browser test the screens for you

Think of this test as a robot that opens a browser and presses the buttons for you.

Install the frontend packages and the test browser once:

```powershell
cd C:\Users\LENOVO\Desktop\Geoassist\frontend
npm ci
npx playwright install chromium
npm run test:e2e
```

Expected: **11 passed** and the command finishes successfully. You also need the backend packages installed and `mongod` available, as in Step 2 above. You do not need to start your normal backend or seed your normal database for this command.

On this computer the new browser download was unavailable and the installed Edge browser stalled while cleaning up its test profile. We successfully ran all 11 tests using an existing Playwright Chromium browser instead:

```powershell
$env:PLAYWRIGHT_EXECUTABLE_PATH = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1148\chrome-win\headless_shell.exe"
npm run test:e2e
```

Use that alternative only if this file exists on your computer. On another computer, normally install Chromium using the first command. You can remove the override afterward with `Remove-Item Env:PLAYWRIGHT_EXECUTABLE_PATH`. The test configuration also accepts `PLAYWRIGHT_CHANNEL` for an installed browser; this phase's final passing run did not use Edge.

What happens behind the scenes:

1. A separate, temporary MongoDB starts on a free port.
2. The real seed adds the demo accounts and Nador records to that temporary database.
3. The real Express backend and Vite frontend start on other free ports.
4. The robot tests login, logout, role restrictions, site editing, reporting, filtering, details, errors and phone layout.
5. Test servers stop and the temporary MongoDB data is removed.

Your development database is untouched. Most checks use real API answers. The test named `feedback` deliberately imitates failed, slow or empty replies to check the messages on screen. It does not claim those replies came from MongoDB.

### B. Start the project yourself

For your own demonstration, keep your transaction-capable database running. The setup in Step 3 above explains this. Use your existing data; if you need missing demo accounts, run the insert-only `npm run seed` from `backend/`. It preserves existing edits and passwords.

Open one terminal:

```powershell
cd C:\Users\LENOVO\Desktop\Geoassist\backend
npm run dev
```

Open another terminal:

```powershell
cd C:\Users\LENOVO\Desktop\Geoassist\frontend
npm run dev
```

Open the address printed by Vite, normally `http://localhost:5173`. If your backend uses another address, copy `frontend/.env.example` to `frontend/.env`, edit `VITE_API_URL` and restart the frontend. The URL must include `/api`, for example `http://localhost:5000/api`.

### C. Log in as a client

Enter `client1@geoassist.ma` and the initial demo password `Demo123456!`. Click **Sign in**.

Expected: the client Overview page opens. You see your name, live counts, recent interventions and a Nador map. Counts depend on your database; they are not fixed numbers in React. If you changed the seeded account's password earlier, use that password instead.

Try the wrong password first. Expected: **Invalid credentials**. The app must not open the client workspace.

Refresh after a successful login. Expected: you stay signed in because the app checks your saved token with `/api/auth/me`.

### D. Add a site

1. Click **My sites**, then **+ Add a site**.
2. Enter `My Nador test workshop` as the name and a fictional Nador address.
3. Choose **Centre-ville** from the active sectors.
4. Click a location in Nador on the map. Longitude and latitude fill themselves.
5. For an easy repeatable example, you can type longitude `-2.9273164` and latitude `35.1778755`.
6. Click **Save site**.

Expected: **Site created successfully.** Your site appears in the table and as a blue map marker. The database Point uses `[-2.9273164, 35.1778755]`, in that order. The selected position was orange in the form. Sector boundaries are examples for the project, not verified official boundaries.

Leave a required field empty or enter longitude `181`. Expected: the browser stops submission. Spaces alone in the name/address also produce a clear error.

### E. Edit it before reporting

Find the new site and click **Edit site**. Change its name or address and save.

Expected: **Site updated successfully.** Because this new site has no intervention yet, its sector and position can still be changed. Do not expect this freedom for seeded sites that already have reports.

### F. Report a breakdown

1. Click **Interventions**, then **+ Report a breakdown**.
2. Select your test workshop. Only your sites in active sectors are offered.
3. Enter a title, such as `Water pump stopped`.
4. Enter a description, such as `The pump stops after starting. Please inspect the power supply.`
5. Click **Submit report**.

Expected: **Breakdown reported successfully.** The new row has **Awaiting assignment** status. React sends the title, description and site ID; the server supplies the owner, sector, position, dates and initial history.

### G. Filter and open the details

Use **Filter by status**. Select **Completed**, then **Awaiting assignment**, then **All statuses**. Assigned and In progress are also available. A status with no matching records should show **No interventions found.**

Open **View details** on your new report. Expected: its description, site, sector, creation date and initial history entry appear. Open a completed demo report too: its four lifecycle entries and existing notes remain readable. This phase shows notes but does not add a note-writing form.

### H. Check the site lock

Return to **My sites** and edit the workshop you just reported.

Expected: a message explains that sector and position are locked. Those fields are disabled. The map no longer changes them when clicked. You can still edit the site's name and address.

The robot also tests the harder case: a report is created while an unlocked edit form is already open. Saving different coordinates then displays the real backend's 409 error and leaves the saved position unchanged. Disabled fields alone are not the security rule; the backend enforces it.

### I. Check roles, logout and direct addresses

- Click **Log out**. Expected: the login page returns and the token is removed.
- Open `/client/sites` while logged out. Expected: the login page.
- Log in as `tech1@geoassist.ma` with the current demo password. Expected: the basic technician dashboard, with account information and no mission controls.
- As a technician, open `/client`. Expected: **Access restricted**.
- As a client, open `/technicien`. Expected: **Access restricted**.
- Open `/anything-missing`. Expected: **Page not found**.
- Log in as client 2. Expected: their own sites and reports, rather than client 1's records.

The automated checks also try another client's known site/report IDs directly. The backend denies them; the frontend displays the error without showing the protected record.

### J. Check the phone layout and failure messages

Make the browser window narrow, or use its phone preview. Navigation moves above the content, forms stack and the page should not scroll sideways. Tables have their own horizontal scroll; swipe them to find the last columns and actions.

Stop your development API and try loading the sites page. Expected: **Cannot reach the server. Please try again.** Start the API again and reload. Loading and empty-result messages are checked automatically too.

The map uses the local polygons but gets background tiles from OpenStreetMap. With no internet, the background can be gray while the boundaries and markers still work. At least one live background tile loaded during the final browser verification; that is not a guarantee of external tile availability at every moment.

### K. Build and lint

```powershell
npm run lint
npm run build
```

Expected: exit code 0 for each. The production files are written to `frontend/dist/`. The build currently prints a size advisory for its main bundle; there are no build errors. For hosted BrowserRouter routes, the host must serve `index.html` when a frontend route is refreshed. This phase does not deploy the app.

## Maintaining this guide

For each completed phase, append its setup, exact requests and bodies, expected responses, failure cases, automatic check commands and checklist. Update changed examples above when needed. Do not mark checks as passed before actually running them.
