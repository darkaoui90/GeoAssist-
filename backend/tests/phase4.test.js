const { test, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const path = require("node:path");
const { startMongo } = require("./helpers/mongo");
const { geography, pointFor, demoId } = require("../seed/nadorData");
const run = promisify(execFile);

process.env.JWT_SECRET = "phase4-isolated-tests-only-secret";
const app = require("../server");
const User = require("../models/User");
const Site = require("../models/Site");
const Secteur = require("../models/Secteur");
const Intervention = require("../models/Intervention");
let mongo, server, baseUrl, client, otherClient, tech1, tech2, sectors;
const tokens = {};
const endpoint = "/api/statistiques/secteurs";

const request = async (url, token = tokens.client) => {
    const response = await fetch(baseUrl + url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    return { status: response.status, body: await response.json() };
};

const newReport = async ({ owner = client, featureIndex = 6, status = "a_prendre_en_charge",
    createdAt = "2026-11-20T08:00:00.000Z", minutes = null, sectorOverride = null } = {}) => {
    const sector = sectorOverride || sectors[featureIndex];
    const site = await Site.create({ name: "Nador statistics fixture", address: "Adresse fictive, Nador",
        client: owner._id, secteur: sector._id, location: pointFor(geography.features[featureIndex]) });
    const date = new Date(createdAt);
    const closedAt = status === "terminee" && minutes !== null ? new Date(+date + minutes * 60000) : null;
    return await Intervention.create({ title: "Statistics fixture", description: "Fixture", client: owner._id,
        site: site._id, secteur: sector._id, location: site.location.toObject(), status,
        technician: status === "a_prendre_en_charge" ? null : status === "en_cours" ? tech2._id : tech1._id,
        createdAt: date, updatedAt: closedAt || date, closedAt,
        history: [{ status: "a_prendre_en_charge", actor: owner._id, date }]
    });
};

before(async () => {
    mongo = await startMongo();
    await mongoose.connect(mongo.uri);
    await Promise.all([User.init(), Site.init(), Secteur.init(), Intervention.init()]);
    [client, otherClient, tech1, tech2] = await User.create([
        { name: "Client", email: "client@phase4.test", password: "unused", role: "client" },
        { name: "Other client", email: "other@phase4.test", password: "unused", role: "client" },
        { name: "Tech 1", email: "tech1@phase4.test", password: "unused", role: "technicien" },
        { name: "Tech 2", email: "tech2@phase4.test", password: "unused", role: "technicien" }
    ]);
    for (const [name, user] of Object.entries({ client, otherClient, tech1, tech2 })) {
        tokens[name] = jwt.sign({ userId: user._id }, process.env.JWT_SECRET);
    }
    sectors = await Secteur.create(geography.features.map(feature => ({ code: feature.properties.code, label: feature.properties.name_fr })));
    server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
    // Only this suite's temporary database is reset.
    await Intervention.deleteMany({});
    await Site.deleteMany({});
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
});

test("statistics: 30/90-minute completions plus an open report give 3/2/60, excluding another client", async () => {
    await newReport({ status: "terminee", minutes: 30 });
    await newReport({ status: "terminee", minutes: 90 });
    await newReport();
    await newReport({ owner: otherClient, status: "terminee", minutes: 900 });
    const response = await request(endpoint);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, [{
        secteur: { _id: sectors[6]._id.toString(), code: "NDR-AREA-007", label: "Centre-ville" },
        total: 3, completed: 2, averageResolutionMinutes: 60
    }]);
    const other = await request(endpoint, tokens.otherClient);
    assert.equal(other.body[0].total, 1);
    assert.equal(other.body[0].averageResolutionMinutes, 900);
    assert.equal((await request(endpoint + "?client=" + otherClient._id)).status, 400);
});

test("statistics: UTC inclusive period uses creation dates, not closure dates", async () => {
    await newReport({ createdAt: "2026-11-20T00:00:00.000Z", status: "terminee", minutes: 30 });
    await newReport({ createdAt: "2026-11-20T23:59:59.999Z" });
    await newReport({ createdAt: "2026-11-20T23:45:00.000Z", status: "terminee", minutes: 90 });
    await newReport({ createdAt: "2026-11-19T23:50:00.000Z", status: "terminee", minutes: 30 });
    await newReport({ createdAt: "2026-11-21T00:00:00.000Z" });
    const day = await request(endpoint + "?startDate=2026-11-20&endDate=2026-11-20");
    assert.equal(day.status, 200);
    assert.equal(day.body[0].total, 3);
    assert.equal(day.body[0].completed, 2);
    assert.equal(day.body[0].averageResolutionMinutes, 60);
    const nextDay = await request(endpoint + "?startDate=2026-11-21&endDate=2026-11-21");
    assert.equal(nextDay.body[0].total, 1);
    assert.equal(nextDay.body[0].completed, 0);
    assert.equal(nextDay.body[0].averageResolutionMinutes, null);
});

test("statistics: groups sectors separately, includes inactive Nador sectors and excludes preserved legacy sectors", async () => {
    await newReport({ featureIndex: 7, status: "terminee", minutes: 45 });
    await newReport({ featureIndex: 6 });
    const legacy = await Secteur.create({ code: "LEGACY_STATS", label: "Legacy fixture" });
    await newReport({ sectorOverride: legacy });
    await Secteur.findByIdAndUpdate(sectors[7]._id, { active: false });
    try {
        const response = await request(endpoint + "?startDate=2026-11-20&endDate=2026-11-20");
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.map(row => row.secteur.code), ["NDR-AREA-007", "NDR-AREA-008"]);
        assert.equal(response.body[0].averageResolutionMinutes, null);
        assert.equal(response.body[1].averageResolutionMinutes, 45);
        assert.equal(response.body[1].secteur.label, geography.features[7].properties.name_fr);
    } finally {
        await Secteur.findByIdAndUpdate(sectors[7]._id, { active: true });
        await Secteur.deleteOne({ _id: legacy._id });
    }
});

test("statistics: open states have null averages; zero-duration completion remains zero; missing closure dates are ignored", async () => {
    const pending = await newReport({ featureIndex: 5 });
    await newReport({ featureIndex: 5, status: "affectee" });
    await newReport({ featureIndex: 5, status: "en_cours" });
    // Even inconsistent legacy closure metadata must not make an open record completed.
    await Intervention.collection.updateOne({ _id: pending._id }, { $set: { closedAt: new Date("2026-11-20T09:00:00Z") } });
    await newReport({ status: "terminee", minutes: 0 });
    await newReport({ featureIndex: 7, status: "terminee" });
    const response = await request(endpoint);
    assert.equal(response.status, 200);
    assert.equal(response.body[0].total, 3);
    assert.equal(response.body[0].completed, 0);
    assert.equal(response.body[0].averageResolutionMinutes, null);
    assert.equal(response.body[1].completed, 1);
    assert.equal(response.body[1].averageResolutionMinutes, 0);
    assert.equal(response.body[2].completed, 1);
    assert.equal(response.body[2].averageResolutionMinutes, null);
});

test("statistics: rejects invalid/repeated/incomplete/reversed dates and accepts real leap days", async () => {
    for (const query of ["startDate=2026-11-20", "endDate=2026-11-20", "startDate=&endDate=",
        "startDate=2026-02-30&endDate=2026-03-01", "startDate=2025-02-29&endDate=2025-03-01",
        "startDate=2100-02-29&endDate=2100-03-01", "startDate=2026-13-01&endDate=2026-13-02",
        "startDate=2026-11-21&endDate=2026-11-20", "startDate=20-11-2026&endDate=2026-11-21",
        "startDate=2026-11-20T00:00:00Z&endDate=2026-11-21", "startDate=hello&endDate=2026-11-21",
        "startDate=2026-11-20&startDate=2026-11-21&endDate=2026-11-22",
        "startDate=2026-11-20&endDate=2026-11-21&endDate=2026-11-22",
        "startDate[]=2026-11-20&endDate=2026-11-21", "from=2026-11-20&to=2026-11-21"]) {
        assert.equal((await request(endpoint + "?" + query)).status, 400, query);
    }
    for (const date of ["2024-02-29", "2000-02-29"]) {
        assert.equal((await request(endpoint + `?startDate=${date}&endDate=${date}`)).status, 200);
    }
});

test("statistics: requires valid authentication and the client role", async () => {
    assert.equal((await request(endpoint, null)).status, 401);
    assert.equal((await request(endpoint, "invalid")).status, 401);
    assert.equal((await request(endpoint, tokens.tech1)).status, 403);
    const expired = jwt.sign({ userId: client._id }, process.env.JWT_SECRET, { expiresIn: -1 });
    assert.equal((await request(endpoint, expired)).status, 401);
});

test("statistics: no interventions or no matching period returns an empty array without zero-filled sectors", async () => {
    assert.deepEqual((await request(endpoint)).body, []);
    await newReport();
    const empty = await request(endpoint + "?startDate=2027-01-01&endDate=2027-01-31");
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body, []);
});

test("complete seed: Nador counts, four statuses, 3/2/60 example, radius demonstration and non-destructive rerun", async () => {
    const seed = () => run(process.execPath, ["seed/seed.js"], {
        cwd: path.join(__dirname, ".."), env: { ...process.env, MONGO_URI: mongo.uri }, windowsHide: true
    });
    await seed();
    assert.equal(await Site.countDocuments(), 7);
    assert.equal(await Intervention.countDocuments(), 13);
    assert.ok(await User.countDocuments({ role: "client" }) >= 2);
    assert.ok(await User.countDocuments({ role: "technicien" }) >= 2);
    assert.equal(await Secteur.countDocuments(), 13);
    assert.deepEqual([...new Set((await Intervention.find()).map(item => item.status))].sort(),
        ["a_prendre_en_charge", "affectee", "en_cours", "terminee"].sort());
    const statsClient = await User.findOne({ email: "client1@geoassist.ma" });
    const token = jwt.sign({ userId: statsClient._id }, process.env.JWT_SECRET);
    const example = await Intervention.find({ _id: { $in: [demoId(211), demoId(212), demoId(213)] } }).sort({ _id: 1 });
    assert.deepEqual(example.map(item => item.closedAt ? (+item.closedAt - +item.createdAt) / 60000 : null), [30, 90, null]);
    const date = example[0].createdAt.toISOString().slice(0, 10);
    const response = await request(endpoint + `?startDate=${date}&endDate=${date}`, token);
    assert.equal(response.status, 200);
    const row = response.body.find(row => row.secteur.code === "NDR-AREA-008");
    assert.equal(row.total, 3);
    assert.equal(row.completed, 2);
    assert.equal(row.averageResolutionMinutes, 60);
    for (const site of await Site.find()) {
        const sector = await Secteur.findById(site.secteur);
        const feature = geography.features.find(feature => feature.properties.code === sector.code);
        assert.deepEqual(site.location.toObject(), pointFor(feature));
    }
    for (const item of await Intervention.find()) {
        const site = await Site.findById(item.site);
        assert.deepEqual(item.location.toObject(), site.location.toObject());
        assert.equal(item.history[0].date.toISOString(), item.createdAt.toISOString());
        assert.equal(item.history.at(-1).status, item.status);
        assert.ok(item.history.every((entry, index) => !index || entry.date >= item.history[index - 1].date));
        if (item.closedAt) assert.equal(+item.closedAt, +item.history.at(-1).date);
    }
    await User.findByIdAndUpdate(tech1._id, { available: true, location: pointFor(geography.features[6]) });
    const close = await request("/api/interventions/proches?radius=0.1", tokens.tech1);
    const wider = await request("/api/interventions/proches?radius=10", tokens.tech1);
    assert.equal(close.status, 200);
    assert.equal(wider.status, 200);
    assert.equal(close.body.length, 1);
    assert.equal(wider.body.length, 5);
    assert.ok(wider.body.some(item => item.distanceKm > 0.1));
    // Simulate upgrading the original six-site/ten-report seed, only in this test DB.
    const newIds = [demoId(211), demoId(212), demoId(213)];
    await Intervention.deleteMany({ _id: { $in: newIds } });
    await Site.deleteOne({ _id: demoId(107) });
    await Site.findByIdAndUpdate(demoId(101), { name: "Pre-existing Phase 3 site name" });
    await Intervention.findByIdAndUpdate(demoId(201), {
        $push: { notes: { text: "Pre-existing client note", author: statsClient._id, date: new Date() } }
    });
    const oldSnapshot = async () => JSON.stringify(await Promise.all([
        Site.find({ _id: { $ne: demoId(107) } }).sort({ _id: 1 }).lean(),
        Intervention.find({ _id: { $nin: newIds } }).sort({ _id: 1 }).lean()
    ]));
    const oldRecords = await oldSnapshot();
    await seed();
    assert.equal(await oldSnapshot(), oldRecords);
    assert.equal(await Site.countDocuments(), 7);
    assert.equal(await Intervention.countDocuments(), 13);
    // Keep an edited demo record, an inactive sector and unrelated records unchanged.
    await Site.findByIdAndUpdate(demoId(107), { name: "Client-edited statistics site" });
    await Secteur.findByIdAndUpdate(sectors[7]._id, { active: false });
    const snapshot = async () => JSON.stringify(await Promise.all(
        [User, Secteur, Site, Intervention].map(Model => Model.find().select("+password").sort({ _id: 1 }).lean())
    ));
    const before = await snapshot();
    await seed();
    assert.equal(await snapshot(), before);
    const inactive = await request(endpoint + `?startDate=${date}&endDate=${date}`, token);
    assert.equal(inactive.body.find(row => row.secteur.code === "NDR-AREA-008").averageResolutionMinutes, 60);
});
