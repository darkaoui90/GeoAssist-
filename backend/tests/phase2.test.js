const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { startMongo } = require("./helpers/mongo");
const { geography, pointFor } = require("../seed/nadorData");

process.env.JWT_SECRET = "phase2-isolated-tests-only-secret";
const app = require("../server");
const User = require("../models/User");
const Secteur = require("../models/Secteur");
const Site = require("../models/Site");
const Intervention = require("../models/Intervention");
let mongo, server, baseUrl, technician, otherTechnician, client, secteur, site;
const tokens = {};
const position = pointFor(geography.features[6]);

const request = async (method, url, token, body) => {
    const response = await fetch(baseUrl + url, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body !== undefined ? { "Content-Type": "application/json" } : {})
        },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
};

before(async () => {
    mongo = await startMongo();
    await mongoose.connect(mongo.uri);
    await Promise.all([User.init(), Secteur.init(), Site.init(), Intervention.init()]);
    [technician, otherTechnician, client] = await User.create([
        { name: "Nador technician", email: "tech@phase2.test", password: "unused", role: "technicien" },
        { name: "Other technician", email: "other@phase2.test", password: "unused", role: "technicien" },
        { name: "Nador client", email: "client@phase2.test", password: "unused", role: "client" }
    ]);
    for (const [name, user] of Object.entries({ technician, otherTechnician, client })) {
        tokens[name] = jwt.sign({ userId: user._id }, process.env.JWT_SECRET);
    }
    secteur = await Secteur.create({ code: geography.features[6].properties.code, label: geography.features[6].properties.name_fr });
    site = await Site.create({ name: "Nador test shop", address: "Centre-ville, Nador", client: client._id, secteur: secteur._id, location: position });
    server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
});

test("availability: starts false, accepts both booleans and updates only the authenticated technician", async () => {
    assert.equal((await User.findById(technician._id)).available, false);
    for (const available of [true, false]) {
        const response = await request("PATCH", "/api/techniciens/me/disponibilite", tokens.technician, { available });
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { available });
        assert.equal((await User.findById(technician._id)).available, available);
        assert.equal((await User.findById(otherTechnician._id)).available, false);
    }
});

test("availability: rejects invalid bodies, ownership overrides and forbidden callers", async () => {
    const url = "/api/techniciens/me/disponibilite";
    for (const body of [undefined, null, [], {}, true, { available: "true" }, { available: 1 },
        { available: null }, { available: {} }, { available: true, userId: otherTechnician._id },
        { available: true, role: "client" }, { available: true, location: position }]) {
        assert.equal((await request("PATCH", url, tokens.technician, body)).status, 400);
    }
    assert.equal((await request("PATCH", url, null, { available: true })).status, 401);
    assert.equal((await request("PATCH", url, "invalid", { available: true })).status, 401);
    assert.equal((await request("PATCH", url, tokens.client, { available: true })).status, 403);
    assert.equal((await User.findById(technician._id)).available, false);
});

test("availability: toggling either way preserves active missions and their history", async () => {
    for (const status of ["affectee", "en_cours"]) {
        const mission = await Intervention.create({
            title: "Nador active mission", description: "Fixture", client: client._id,
            site: site._id, secteur: secteur._id, location: position, technician: technician._id,
            status, history: [{ status, actor: technician._id }]
        });
        const before = JSON.stringify(await Intervention.findById(mission._id));
        for (const available of [true, false]) {
            assert.equal((await request("PATCH", "/api/techniciens/me/disponibilite", tokens.technician, { available })).status, 200);
            assert.equal(JSON.stringify(await Intervention.findById(mission._id)), before);
        }
        await Intervention.deleteOne({ _id: mission._id });
    }
});

test("position: saves the Nador Point and server date together, without changing availability or another user", async () => {
    const url = "/api/techniciens/me/position";
    const before = Date.now();
    const response = await request("PATCH", url, tokens.technician, { location: position });
    const after = Date.now();
    assert.equal(response.status, 200);
    assert.deepEqual(Object.keys(response.body).sort(), ["location", "positionUpdatedAt"]);
    assert.deepEqual(response.body.location, position);
    const savedDate = Date.parse(response.body.positionUpdatedAt);
    assert.ok(savedDate >= before && savedDate <= after);
    const user = await User.findById(technician._id);
    assert.deepEqual(user.location.toObject(), position);
    assert.equal(+user.positionUpdatedAt, savedDate);
    assert.equal(user.available, false);
    assert.equal((await User.findById(otherTechnician._id)).location, undefined);

    const nextPoint = pointFor(geography.features[2]);
    const next = await request("PATCH", url, tokens.technician, { location: nextPoint });
    assert.equal(next.status, 200);
    assert.deepEqual(next.body.location, nextPoint);
    assert.ok(Date.parse(next.body.positionUpdatedAt) >= savedDate);
});

test("position: rejects invalid GeoJSON and date/identity overrides without partial updates", async () => {
    const url = "/api/techniciens/me/position";
    const before = JSON.stringify(await User.findById(technician._id));
    const invalidPoints = [null, {}, [], "Point", { type: "LineString", coordinates: position.coordinates },
        { type: "Polygon", coordinates: [[[...position.coordinates]]] },
        { type: "Point" }, { type: "Point", coordinates: [] },
        { type: "Point", coordinates: [-2.92] }, { type: "Point", coordinates: [-2.92, 35.17, 0] },
        { type: "Point", coordinates: [181, 35.17] }, { type: "Point", coordinates: [-181, 35.17] },
        { type: "Point", coordinates: [-2.92, 91] }, { type: "Point", coordinates: [-2.92, -91] },
        { type: "Point", coordinates: ["-2.92", 35.17] }, { type: "Point", coordinates: [null, 35.17] },
        { type: "Point", coordinates: [true, 35.17] }, { type: "Point", coordinates: [1e309, 35.17] }];
    for (const location of invalidPoints) {
        assert.equal((await request("PATCH", url, tokens.technician, { location })).status, 400);
    }
    for (const body of [undefined, {}, [], { location: position, userId: otherTechnician._id },
        { location: position, positionUpdatedAt: "2000-01-01" }, { location: position, available: true }]) {
        assert.equal((await request("PATCH", url, tokens.technician, body)).status, 400);
    }
    assert.equal((await request("PATCH", url, null, { location: position })).status, 401);
    assert.equal((await request("PATCH", url, tokens.client, { location: position })).status, 403);
    assert.equal(JSON.stringify(await User.findById(technician._id)), before);
});

test("position: updating while assigned preserves the mission and history", async () => {
    const mission = await Intervention.create({
        title: "Nador position fixture", description: "Fixture", client: client._id,
        site: site._id, secteur: secteur._id, location: position, technician: technician._id,
        status: "affectee", history: [{ status: "affectee", actor: technician._id }]
    });
    const before = JSON.stringify(await Intervention.findById(mission._id));
    assert.equal((await request("PATCH", "/api/techniciens/me/position", tokens.technician, { location: position })).status, 200);
    assert.equal(JSON.stringify(await Intervention.findById(mission._id)), before);
    await Intervention.deleteOne({ _id: mission._id });
});

test("nearby: validates radius before searching, protects the route and checks availability/position", async () => {
    const url = "/api/interventions/proches";
    for (const suffix of ["", "?radius=", "?radius=hello", "?radius=0", "?radius=-1", "?radius=0.09",
        "?radius=50.01", "?radius=Infinity", "?radius=NaN", "?radius=0x10", "?radius=1e1",
        "?radius=10&radius=20", "?radius[]=10", "?radius=%20"]) {
        assert.equal((await request("GET", url + suffix, tokens.technician)).status, 400);
    }
    assert.equal((await request("GET", url + "?radius=10", null)).status, 401);
    assert.equal((await request("GET", url + "?radius=10", "invalid")).status, 401);
    assert.equal((await request("GET", url + "?radius=10", tokens.client)).status, 403);
    const unavailable = await request("GET", url + "?radius=10", tokens.technician);
    assert.equal(unavailable.status, 409);
    assert.match(unavailable.body.message, /unavailable/);
    await request("PATCH", "/api/techniciens/me/disponibilite", tokens.otherTechnician, { available: true });
    const noPosition = await request("GET", url + "?radius=10", tokens.otherTechnician);
    assert.equal(noPosition.status, 409);
    assert.match(noPosition.body.message, /position/);
});

test("nearby: rejects both active mission statuses, and availability cannot bypass busy checks", async () => {
    await request("PATCH", "/api/techniciens/me/disponibilite", tokens.technician, { available: true });
    for (const status of ["affectee", "en_cours"]) {
        const mission = await Intervention.create({
            title: "Busy Nador fixture", description: "Fixture", client: client._id,
            site: site._id, secteur: secteur._id, location: position, technician: technician._id,
            status, history: [{ status, actor: technician._id }]
        });
        const response = await request("GET", "/api/interventions/proches?radius=10", tokens.technician);
        assert.equal(response.status, 409);
        assert.match(response.body.message, /active mission/);
        await Intervention.deleteOne({ _id: mission._id });
    }
});

// Independent spherical distance formula to check MongoDB's meter/km conversion.
const distanceKm = (first, second) => {
    const radians = degrees => degrees * Math.PI / 180;
    const [lon1, lat1] = first.map(radians);
    const [lon2, lat2] = second.map(radians);
    const a = Math.sin((lat2 - lat1) / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

test("nearby: real indexed aggregation returns five nearest Nador reports with a strict public projection", async () => {
    assert.equal((await Intervention.collection.indexes()).some(index => index.key.location === "2dsphere"), true);
    await request("PATCH", "/api/techniciens/me/position", tokens.technician, { location: position });
    const secondClient = await User.create({ name: "Other Nador client", email: "second@phase2.test", password: "unused", role: "client" });
    const open = [];
    // Insert in reverse distance order so insertion order cannot accidentally pass.
    const ranked = geography.features.map(feature => ({
        feature, point: pointFor(feature), distance: distanceKm(position.coordinates, pointFor(feature).coordinates)
    })).sort((a, b) => b.distance - a.distance);
    for (let index = 0; index < ranked.length; index++) {
        const { feature, point, distance } = ranked[index];
        let sector = await Secteur.findOne({ code: feature.properties.code });
        if (!sector) sector = await Secteur.create({ code: feature.properties.code, label: feature.properties.name_fr });
        const owner = index % 2 ? client : secondClient;
        const place = await Site.create({ name: `Site ${feature.properties.name_fr}`, address: "Private Nador address", client: owner._id, secteur: sector._id, location: point });
        const report = await Intervention.create({
            title: `Open ${feature.properties.name_fr}`, description: "Private breakdown description",
            client: owner._id, site: place._id, secteur: sector._id, location: point,
            history: [{ status: "a_prendre_en_charge", actor: owner._id }],
            notes: [{ text: "Private note", author: owner._id }]
        });
        open.push({ id: report._id.toString(), distance, siteName: place.name, sector: sector.toObject(), owner: owner._id.toString() });
    }
    const nearest = open.slice().sort((a, b) => a.distance - b.distance);
    // Non-open records and a wrongly assigned pending record must not leak in.
    for (const status of ["affectee", "en_cours", "terminee", "a_prendre_en_charge"]) {
        const tech = status === "affectee" ? otherTechnician._id :
            status === "en_cours" ? new mongoose.Types.ObjectId() : otherTechnician._id;
        await Intervention.create({ title: `Excluded ${status}`, description: "Private", client: client._id,
            site: site._id, secteur: secteur._id, location: position, status, technician: tech });
    }
    const legacy = await Secteur.create({ code: "LEGACY_TEST", label: "Legacy fixture" });
    await Intervention.create({ title: "Legacy excluded", description: "Private", client: client._id,
        site: site._id, secteur: legacy._id, location: position });

    for (const radius of [0.1, 0.5, 1, 2, 10, 50]) {
        const response = await request("GET", `/api/interventions/proches?radius=${radius}`, tokens.technician);
        assert.equal(response.status, 200);
        const expected = nearest.filter(item => item.distance <= radius).slice(0, 5);
        assert.deepEqual(response.body.map(item => item._id), expected.map(item => item.id));
        for (let index = 0; index < response.body.length; index++) {
            const item = response.body[index];
            const known = expected[index];
            assert.deepEqual(Object.keys(item).sort(), ["_id", "distanceKm", "secteur", "siteName", "title"]);
            assert.deepEqual(Object.keys(item.secteur).sort(), ["_id", "code", "label"]);
            assert.equal(item.siteName, known.siteName);
            assert.equal(item.secteur.code, known.sector.code);
            // MongoDB's Earth radius differs slightly; allow 0.2% plus 1 mm.
            assert.ok(Math.abs(item.distanceKm - known.distance) <= known.distance * 0.002 + 0.000001);
            assert.ok(item.distanceKm <= radius);
            if (index) assert.ok(item.distanceKm >= response.body[index - 1].distanceKm);
        }
    }
    assert.ok(nearest.some(item => item.distance > 0.5));
    const discovery = await request("GET", "/api/interventions/proches?radius=10", tokens.technician);
    assert.equal(discovery.body.length, 5);
    assert.equal((await request("GET", `/api/interventions/${discovery.body[0]._id}`, tokens.technician)).status, 404);
    // Inactive sectors do not hide already-existing open reports.
    await Secteur.findByIdAndUpdate(nearest[0].sector._id, { active: false });
    assert.ok((await request("GET", "/api/interventions/proches?radius=10", tokens.technician)).body.some(item => item._id === nearest[0].id));

    // A completed mission is not an active mission and must not block search.
    await Intervention.create({ title: "Technician completed fixture", description: "Fixture", client: client._id,
        site: site._id, secteur: secteur._id, location: position, status: "terminee", technician: technician._id });
    assert.equal((await request("GET", "/api/interventions/proches?radius=10", tokens.technician)).status, 200);
    // Only the isolated test database is cleared here.
    await Intervention.deleteMany({});
    const empty = await request("GET", "/api/interventions/proches?radius=10", tokens.technician);
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body, []);
});
