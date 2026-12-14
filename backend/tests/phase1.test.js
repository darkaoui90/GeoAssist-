const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const path = require("node:path");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { startMongo } = require("./helpers/mongo");
const { geography, pointFor, demoId } = require("../seed/nadorData");

// Set before importing the app; dotenv does not replace these values.
process.env.JWT_SECRET = "phase1-isolated-tests-only-secret";
const app = require("../server");
const User = require("../models/User");
const Site = require("../models/Site");
const Secteur = require("../models/Secteur");
const Intervention = require("../models/Intervention");
const run = promisify(execFile);
let mongo, server, baseUrl, users, secteurs;
const tokens = {};
const point = { type: "Point", coordinates: [-2.9066678, 35.211686] };

const request = async (method, url, token, body) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(baseUrl + url, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
};
const newSite = async (token = tokens.client1, secteur = secteurs[0]._id.toString()) => {
    const response = await request("POST", "/api/sites", token, {
        name: "Test site", address: "Nador", secteur, location: point
    });
    assert.equal(response.status, 201);
    return response.body;
};
const report = (site, extra = {}) => ({ title: " Broken pump ", description: " Water is leaking ", site: site._id, ...extra });

before(async () => {
    mongo = await startMongo();
    process.env.MONGO_URI = mongo.uri;
    await mongoose.connect(mongo.uri);
    await Promise.all([User.init(), Site.init(), Secteur.init(), Intervention.init()]);
    // Exercise the real seed twice; this must not duplicate or reset accounts.
    for (let i = 0; i < 2; i++) {
        await run(process.execPath, ["seed/seed.js"], {
            cwd: path.join(__dirname, ".."), env: process.env, windowsHide: true
        });
    }
    users = await User.find().sort({ email: 1 });
    secteurs = await Secteur.find().sort({ code: 1 });
    server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    for (const [name, email] of Object.entries({
        client1: "client1@geoassist.ma", client2: "client2@geoassist.ma",
        tech1: "tech1@geoassist.ma", tech2: "tech2@geoassist.ma"
    })) {
        const response = await request("POST", "/api/auth/login", null, { email, password: "Demo123456!" });
        assert.equal(response.status, 200);
        tokens[name] = response.body.token;
    }
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
});

test("seed is repeatable, passwords are hashed and model indexes exist", async () => {
    assert.equal(users.length, 4);
    assert.equal(secteurs.length, 13);
    const user = await User.findOne({ email: "client1@geoassist.ma" }).select("+password");
    assert.notEqual(user.password, "Demo123456!");
    assert.equal(await bcrypt.compare("Demo123456!", user.password), true);
    assert.equal(users.filter(user => user.role === "technicien").every(user => !user.available), true);
    assert.equal((await Intervention.collection.indexes()).some(index => index.key.location === "2dsphere"), true);
    assert.equal((await User.collection.indexes()).some(index => index.key.email === 1 && index.unique), true);
});

test("Nador seed creates 13 sectors, 7 sites and 13 reports, preserving existing records on rerun", async () => {
    assert.equal(await Site.countDocuments(), 7);
    assert.equal(await Intervention.countDocuments(), 13);
    for (const feature of geography.features) {
        const secteur = await Secteur.findOne({ code: feature.properties.code });
        assert.equal(secteur.label, feature.properties.name_fr);
    }
    for (const site of await Site.find()) {
        const secteur = await Secteur.findById(site.secteur);
        const feature = geography.features.find(item => item.properties.code === secteur.code);
        assert.deepEqual(site.location.toObject(), pointFor(feature));
        assert.match(site.address, /Nador/);
    }
    for (const item of await Intervention.find()) {
        const site = await Site.findById(item.site);
        assert.equal(item.client.toString(), site.client.toString());
        assert.equal(item.secteur.toString(), site.secteur.toString());
        assert.deepEqual(item.location.toObject(), site.location.toObject());
        assert.equal(item.history[0].status, "a_prendre_en_charge");
        assert.equal(+item.createdAt, +item.history[0].date);
        assert.equal(item.history.at(-1).status, item.status);
        if (item.closedAt) assert.equal(+item.closedAt, +item.history.at(-1).date);
    }
    assert.equal(new Set((await Intervention.find()).map(item => item.status)).size, 4);
    for (const user of users.filter(item => item.role === "technicien")) {
        assert.equal(user.location.type, "Point");
        assert.ok(user.positionUpdatedAt instanceof Date);
    }

    // All changes/deletions in this test are confined to its temporary database.
    const legacy = await Secteur.create({ code: "LEGACY_TEST", label: "Archived sector" });
    const legacySite = await Site.create({ name: "Preserve me", address: "Nador", client: users[0]._id, secteur: legacy._id, location: point });
    await Site.findByIdAndUpdate(demoId(101), { name: "Client-edited demo name" });
    await Secteur.findOneAndUpdate({ code: "NDR-AREA-013" }, { active: false });
    const snapshot = async () => JSON.stringify(await Promise.all(
        [User, Secteur, Site, Intervention].map(Model => Model.find().select("+password").sort({ _id: 1 }).lean())
    ));
    const beforeRerun = await snapshot();
    await run(process.execPath, ["seed/seed.js"], {
        cwd: path.join(__dirname, ".."), env: process.env, windowsHide: true
    });
    assert.equal(await snapshot(), beforeRerun);
    assert.ok(await Site.findById(legacySite._id));
    await Secteur.findOneAndUpdate({ code: "NDR-AREA-013" }, { active: true });
    await Secteur.deleteOne({ _id: legacy._id });
    // Remaining groups prepare their own reports, including assignment fixtures.
    await Intervention.deleteMany({});
    await Site.deleteMany({});
});

test("login normalizes email, validates credentials/body and hides password", async () => {
    for (const body of [undefined, {}, { email: 8, password: "x" }, { email: "x", password: {} }]) {
        assert.equal((await request("POST", "/api/auth/login", null, body)).status, 400);
    }
    assert.equal((await request("POST", "/api/auth/login", null, { email: "client1@geoassist.ma", password: "wrong" })).status, 401);
    const login = await request("POST", "/api/auth/login", null, { email: " CLIENT1@GEOASSIST.MA ", password: "Demo123456!" });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.password, undefined);
    const me = await request("GET", "/api/auth/me", tokens.client1);
    assert.equal(me.status, 200);
    assert.equal(me.body.password, undefined);
});

test("authentication rejects missing, tampered, expired and invalid-identity tokens", async () => {
    const id = users[0]._id;
    const invalid = [undefined, "bad", jwt.sign({ userId: id }, "wrong"),
        jwt.sign({ userId: id }, process.env.JWT_SECRET, { expiresIn: -1 }),
        jwt.sign({ userId: "bad" }, process.env.JWT_SECRET),
        jwt.sign({}, process.env.JWT_SECRET),
        jwt.sign({ userId: new mongoose.Types.ObjectId() }, process.env.JWT_SECRET)];
    for (const token of invalid) {
        assert.equal((await request("GET", "/api/auth/me", token)).status, 401);
        assert.equal((await request("GET", "/api/interventions", token)).status, 401);
    }
});

test("sector filters and client-only authorization remain functional", async () => {
    assert.equal((await request("GET", "/api/secteurs", tokens.client1)).body.length, 13);
    assert.equal((await request("GET", "/api/secteurs?active=true", tokens.client1)).body.length, 13);
    assert.deepEqual((await request("GET", "/api/secteurs?active=false", tokens.client1)).body, []);
    assert.equal((await request("GET", "/api/secteurs?active=bad", tokens.client1)).status, 400);
    assert.equal((await request("GET", "/api/secteurs", tokens.tech1)).status, 403);
    assert.equal((await request("GET", "/api/sites", tokens.tech1)).status, 403);
    assert.equal((await request("POST", "/api/interventions", tokens.tech1, {})).status, 403);
});

test("site validation, ownership and updates before a first intervention", async () => {
    const site = await newSite();
    const otherSites = await request("GET", "/api/sites", tokens.client2);
    assert.equal(otherSites.body.some(item => item._id === site._id), false);
    assert.equal((await request("PATCH", `/api/sites/${site._id}`, tokens.client2, { name: "Stolen" })).status, 403);
    assert.equal((await request("PATCH", "/api/sites/bad", tokens.client1, { name: "X" })).status, 400);
    const changed = await request("PATCH", `/api/sites/${site._id}`, tokens.client1, {
        secteur: secteurs[1]._id.toString(), location: pointFor(geography.features[1])
    });
    assert.equal(changed.status, 200);
    assert.deepEqual(changed.body.location.coordinates, pointFor(geography.features[1]).coordinates);
    assert.equal(changed.body.secteur, secteurs[1]._id.toString());
    for (const location of [null, {}, { type: "LineString", coordinates: [0, 0] },
        { type: "Point", coordinates: [181, 0] }, { type: "Point", coordinates: [0, 91] },
        { type: "Point", coordinates: ["0", 0] }, { type: "Point", coordinates: [0] }]) {
        assert.equal((await request("POST", "/api/sites", tokens.client1, {
            name: "X", address: "Y", secteur: secteurs[0]._id, location
        })).status, 400);
    }
    assert.equal((await request("POST", "/api/sites", tokens.client1, { name: "X", address: "Y", secteur: secteurs[0]._id, location: point, client: users[1]._id })).status, 400);
});

test("creation copies trusted site fields, trims text, dates and records initial history", async () => {
    const site = await newSite();
    const response = await request("POST", "/api/interventions", tokens.client1, report(site));
    assert.equal(response.status, 201);
    const item = response.body;
    assert.equal(item.client, site.client);
    assert.equal(item.site, site._id);
    assert.equal(item.secteur, site.secteur);
    assert.deepEqual(item.location, point);
    assert.equal(item.title, "Broken pump");
    assert.equal(item.description, "Water is leaking");
    assert.equal(item.status, "a_prendre_en_charge");
    assert.equal(item.technician, null);
    assert.equal(item.history.length, 1);
    assert.equal(item.history[0].actor, site.client);
    assert.equal(item.history[0].status, item.status);
    assert.ok(Number.isFinite(Date.parse(item.createdAt)));
    assert.ok(Number.isFinite(Date.parse(item.history[0].date)));
    const detail = await request("GET", `/api/interventions/${item._id}`, tokens.client1);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.site.name, site.name);
    assert.equal(detail.body.secteur.code, secteurs[0].code);
    assert.deepEqual(detail.body.notes, []);
});

test("invalid report data, missing/foreign sites and inactive sectors are rejected without writes", async () => {
    const site = await newSite();
    const count = await Intervention.countDocuments();
    for (const body of [undefined, null, [], {}, report(site, { title: " " }),
        report(site, { description: 9 }), report(site, { site: "bad" }),
        report(site, { site: { $ne: null } }), report(site, { client: users[1]._id }),
        report(site, { status: "terminee" }), report(site, { location: point }),
        { title: "X", site: site._id }, { title: "X", description: "Y" }]) {
        assert.equal((await request("POST", "/api/interventions", tokens.client1, body)).status, 400);
    }
    assert.equal((await request("POST", "/api/interventions", tokens.client2, report(site))).status, 403);
    assert.equal((await request("POST", "/api/interventions", tokens.client1, report({ _id: new mongoose.Types.ObjectId() }))).status, 404);
    await Secteur.findByIdAndUpdate(site.secteur, { active: false });
    try {
        assert.equal((await request("POST", "/api/interventions", tokens.client1, report(site))).status, 400);
        assert.equal((await request("POST", "/api/sites", tokens.client1, { name: "X", address: "Y", secteur: site.secteur, location: point })).status, 400);
        const active = await request("GET", "/api/secteurs?active=true", tokens.client1);
        assert.equal(active.body.some(item => item._id === site.secteur), false);
    } finally {
        await Secteur.findByIdAndUpdate(site.secteur, { active: true });
    }
    assert.equal(await Intervention.countDocuments(), count);
    // Failed creation must not freeze the site or leave its transaction write behind.
    assert.equal((await Site.findById(site._id)).__v, 0);
    assert.equal((await request("PATCH", `/api/sites/${site._id}`, tokens.client1, { location: pointFor(geography.features[1]) })).status, 200);
});

test("lists/details isolate clients and assigned technicians; status and sector filters combine", async () => {
    const first = await newSite();
    const second = await newSite(tokens.client2, secteurs[1]._id.toString());
    const a = (await request("POST", "/api/interventions", tokens.client1, report(first))).body;
    const b = (await request("POST", "/api/interventions", tokens.client2, report(second))).body;
    const tech1 = users.find(user => user.email === "tech1@geoassist.ma");
    // Assignment is a fixture, not an endpoint implemented in this phase.
    await Intervention.findByIdAndUpdate(a._id, { technician: tech1._id, status: "affectee" });
    for (const [token, expected] of [[tokens.client1, true], [tokens.tech1, true], [tokens.client2, false], [tokens.tech2, false]]) {
        assert.equal((await request("GET", `/api/interventions/${a._id}`, token)).status, expected ? 200 : 404);
    }
    assert.equal((await request("GET", `/api/interventions/${b._id}`, tokens.client1)).status, 404);
    assert.equal((await request("GET", `/api/interventions/${b._id}`, tokens.tech1)).status, 404);
    assert.equal((await request("GET", "/api/interventions/bad", tokens.client1)).status, 400);
    assert.equal((await request("GET", `/api/interventions/${new mongoose.Types.ObjectId()}`, tokens.client1)).status, 404);
    const mine = await request("GET", "/api/interventions", tokens.client1);
    assert.ok(mine.body.every(item => item.client === first.client));
    const assigned = await request("GET", "/api/interventions", tokens.tech1);
    assert.deepEqual(assigned.body.map(item => item._id), [a._id]);
    assert.deepEqual((await request("GET", "/api/interventions", tokens.tech2)).body, []);
    const filtered = await request("GET", `/api/interventions?status=affectee&secteur=${first.secteur}`, tokens.client1);
    assert.deepEqual(filtered.body.map(item => item._id), [a._id]);
    assert.deepEqual((await request("GET", `/api/interventions?status=affectee&secteur=${second.secteur}`, tokens.tech1)).body, []);
    for (const query of ["status=bad", "status=affectee&status=en_cours", "secteur=bad", `secteur=${first.secteur}&secteur=${second.secteur}`]) {
        assert.equal((await request("GET", `/api/interventions?${query}`, tokens.client1)).status, 400);
    }
    await Secteur.findByIdAndUpdate(first.secteur, { active: false });
    try {
        assert.equal((await request("GET", `/api/interventions/${a._id}`, tokens.client1)).status, 200);
        assert.equal((await request("GET", `/api/interventions/${a._id}`, tokens.tech1)).status, 200);
    } finally {
        await Secteur.findByIdAndUpdate(first.secteur, { active: true });
    }
});

test("reported sites freeze sector/location but allow name/address and unchanged coordinates", async () => {
    const site = await newSite();
    assert.equal((await request("POST", "/api/interventions", tokens.client1, report(site))).status, 201);
    for (const patch of [{ secteur: secteurs[1]._id }, { location: pointFor(geography.features[1]) }]) {
        assert.equal((await request("PATCH", `/api/sites/${site._id}`, tokens.client1, patch)).status, 409);
    }
    const patch = await request("PATCH", `/api/sites/${site._id}`, tokens.client1, {
        name: "Renamed", address: "New address", secteur: site.secteur, location: point
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.body.name, "Renamed");
    assert.equal(patch.body.address, "New address");
});

test("simultaneous first reports and site changes never produce conflicting snapshots", async () => {
    for (let i = 0; i < 12; i++) {
        const site = await newSite();
        const patchData = { secteur: secteurs[1]._id.toString(), location: pointFor(geography.features[1]) };
        const jobs = [
            () => request("POST", "/api/interventions", tokens.client1, report(site)),
            () => request("PATCH", `/api/sites/${site._id}`, tokens.client1, patchData),
            () => request("POST", "/api/interventions", tokens.client1, report(site))
        ];
        if (i % 2) jobs.reverse();
        const results = await Promise.all(jobs.map(job => job()));
        assert.ok(results.every(result => [200, 201, 409].includes(result.status)));
        assert.equal(results.filter(result => result.status === 201).length, 2);
        const storedSite = await Site.findById(site._id);
        const interventions = await Intervention.find({ site: site._id });
        assert.equal(interventions.length, 2);
        for (const item of interventions) {
            assert.equal(item.secteur.toString(), storedSite.secteur.toString());
            assert.deepEqual([...item.location.coordinates], [...storedSite.location.coordinates]);
            assert.equal(item.history.length, 1);
        }
        assert.equal((await request("PATCH", `/api/sites/${site._id}`, tokens.client1, { location: pointFor(geography.features[2]) })).status, 409);
    }
});

test("central error handler returns safe JSON for malformed request bodies", async () => {
    const response = await fetch(baseUrl + "/api/interventions", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokens.client1}` }, body: '{"title":'
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { message: "Invalid request data" });
});

test("standalone MongoDB returns a clear error without partially changing a site", async () => {
    const standalone = await startMongo(false);
    await mongoose.disconnect();
    try {
        await mongoose.connect(standalone.uri);
        const client = await User.create({ name: "Standalone", email: "standalone@test.local", password: "unused", role: "client" });
        const secteur = await Secteur.create({ code: "TEST", label: "Test" });
        const site = await Site.create({ name: "Test", address: "Test", client: client._id, secteur: secteur._id, location: point });
        const token = jwt.sign({ userId: client._id }, process.env.JWT_SECRET);
        const response = await request("POST", "/api/interventions", token, report(site));
        assert.equal(response.status, 503);
        assert.match(response.body.message, /replica set/);
        assert.equal((await request("PATCH", `/api/sites/${site._id}`, token, { name: "Changed" })).status, 503);
        assert.equal((await Site.findById(site._id)).name, "Test");
        assert.equal(await Intervention.countDocuments(), 0);
    } finally {
        await mongoose.disconnect();
        await standalone.stop();
        await mongoose.connect(mongo.uri);
    }
});
