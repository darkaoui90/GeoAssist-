const { test, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { startMongo } = require("./helpers/mongo");
const { geography, pointFor } = require("../seed/nadorData");

process.env.JWT_SECRET = "phase3-isolated-tests-only-secret";
const app = require("../server");
const User = require("../models/User");
const Site = require("../models/Site");
const Secteur = require("../models/Secteur");
const Intervention = require("../models/Intervention");
let mongo, server, baseUrl, client, otherClient, tech1, tech2, sectors;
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

const newReport = async (featureIndex = 6) => {
    const site = await Site.create({ name: "Nador phase 3 site", address: "Adresse fictive, Nador",
        client: client._id, secteur: sectors[featureIndex]._id, location: pointFor(geography.features[featureIndex]) });
    return await Intervention.create({ title: "Nador phase 3 report", description: "Fixture",
        client: client._id, site: site._id, secteur: site.secteur, location: site.location.toObject(),
        history: [{ status: "a_prendre_en_charge", actor: client._id }] });
};
const accept = (report, token = tokens.tech1, radius = 10) =>
    request("PATCH", `/api/interventions/${report._id}/prise-en-charge`, token, { radius });
const changeStatus = (report, status, token = tokens.tech1) =>
    request("PATCH", `/api/interventions/${report._id}/statut`, token, { status });
const addNote = (report, text, token = tokens.client) =>
    request("POST", `/api/interventions/${report._id}/notes`, token, { text });

before(async () => {
    mongo = await startMongo();
    await mongoose.connect(mongo.uri);
    await Promise.all([User.init(), Site.init(), Secteur.init(), Intervention.init()]);
    [client, otherClient, tech1, tech2] = await User.create([
        { name: "Client", email: "client@phase3.test", password: "unused", role: "client" },
        { name: "Other client", email: "other@phase3.test", password: "unused", role: "client" },
        { name: "Tech 1", email: "tech1@phase3.test", password: "unused", role: "technicien" },
        { name: "Tech 2", email: "tech2@phase3.test", password: "unused", role: "technicien" }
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
    // Reset fixtures only in this suite's temporary database, never development data.
    await Intervention.deleteMany({});
    await Site.deleteMany({});
    await User.updateMany({ role: "technicien" }, { $set: { available: true, location: position, positionUpdatedAt: new Date() } });
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
});

test("assignment: accepts an eligible Nador report, saving technician/status/history together", async () => {
    const report = await newReport();
    assert.equal((await request("GET", `/api/interventions/${report._id}`, tokens.tech1)).status, 404);
    const response = await accept(report);
    assert.equal(response.status, 200);
    assert.equal(response.body.technician, tech1._id.toString());
    assert.equal(response.body.status, "affectee");
    assert.equal(response.body.history.length, 2);
    assert.equal(response.body.history[1].actor, tech1._id.toString());
    assert.equal(response.body.history[1].status, "affectee");
    assert.ok(Number.isFinite(Date.parse(response.body.history[1].date)));
    assert.equal(response.body.closedAt, null);
    assert.equal((await User.findById(tech1._id)).available, true);
    assert.equal((await request("GET", `/api/interventions/${report._id}`, tokens.tech1)).status, 200);
    assert.equal((await accept(report)).status, 409);
    assert.equal((await Intervention.findById(report._id)).history.length, 2);
});

test("assignment: validates radius/IDs/fields and authentication/role", async () => {
    const report = await newReport();
    const url = `/api/interventions/${report._id}/prise-en-charge`;
    for (const body of [undefined, {}, [], { radius: "10" }, { radius: 0 }, { radius: 0.09 },
        { radius: 50.01 }, { radius: null }, { radius: true },
        { radius: 10, technician: tech2._id }, { radius: 10, status: "terminee" }, { radius: 10, actor: client._id }]) {
        assert.equal((await request("PATCH", url, tokens.tech1, body)).status, 400);
    }
    assert.equal((await request("PATCH", "/api/interventions/bad/prise-en-charge", tokens.tech1, { radius: 10 })).status, 400);
    assert.equal((await accept({ _id: new mongoose.Types.ObjectId() })).status, 404);
    assert.equal((await accept(report, null)).status, 401);
    assert.equal((await accept(report, "invalid")).status, 401);
    assert.equal((await accept(report, tokens.client)).status, 403);
    assert.equal((await Intervention.findById(report._id)).history.length, 1);
});

test("assignment: rejects unavailable/positionless/busy technicians and rechecks after discovery", async () => {
    const report = await newReport();
    assert.equal((await request("GET", "/api/interventions/proches?radius=10", tokens.tech1)).status, 200);
    await User.findByIdAndUpdate(tech1._id, { available: false });
    assert.equal((await accept(report)).status, 409);
    await User.findByIdAndUpdate(tech1._id, { available: true, $unset: { location: 1 } });
    assert.equal((await accept(report)).status, 409);
    await User.findByIdAndUpdate(tech1._id, { location: position });
    assert.equal((await accept(report)).status, 200);
    assert.equal((await accept(await newReport())).status, 409);
});

test("assignment: enforces radius/Nador sector, accepts boundary radii, and treats inactive existing records", async () => {
    const far = await newReport(0);
    assert.equal((await accept(far, tokens.tech1, 0.1)).status, 409);
    assert.equal((await Intervention.findById(far._id)).status, "a_prendre_en_charge");
    assert.equal((await accept(far, tokens.tech1, 50)).status, 200);
    const close = await newReport();
    assert.equal((await accept(close, tokens.tech2, 0.1)).status, 200);
    await Intervention.deleteMany({});
    const old = await newReport();
    const legacy = await Secteur.create({ code: "LEGACY_PHASE3", label: "Legacy fixture" });
    await Intervention.findByIdAndUpdate(old._id, { secteur: legacy._id });
    assert.equal((await accept(old)).status, 409);
    await Intervention.findByIdAndUpdate(old._id, { secteur: sectors[6]._id });
    await Secteur.findByIdAndUpdate(sectors[6]._id, { active: false });
    try { assert.equal((await accept(old)).status, 200); }
    finally { await Secteur.findByIdAndUpdate(sectors[6]._id, { active: true }); }
});

test("assignment race: two technicians cannot accept the same report; exactly one history entry wins", async () => {
    for (let round = 0; round < 10; round++) {
        await Intervention.deleteMany({});
        const report = await newReport();
        const responses = await Promise.all([accept(report, tokens.tech1), accept(report, tokens.tech2)]);
        assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
        const stored = await Intervention.findById(report._id);
        assert.equal(stored.status, "affectee");
        assert.equal(stored.history.length, 2);
        assert.equal(stored.history[1].actor.toString(), stored.technician.toString());
        assert.equal(stored.technician.toString(), responses.find(response => response.status === 200).body.technician);
    }
});

test("assignment race: one technician cannot accept two active reports; the losing write leaves no history", async () => {
    for (let round = 0; round < 10; round++) {
        await Intervention.deleteMany({});
        const reports = await Promise.all([newReport(), newReport()]);
        const responses = await Promise.all(reports.map(report => accept(report)));
        assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
        const stored = await Intervention.find({ _id: { $in: reports.map(report => report._id) } });
        assert.equal(stored.filter(report => report.status === "affectee").length, 1);
        const loser = stored.find(report => report.status === "a_prendre_en_charge");
        assert.equal(loser.technician, null);
        assert.equal(loser.history.length, 1);
    }
});

test("assignment: the actual unique partial index independently rejects a second active mission", async () => {
    const index = (await Intervention.collection.indexes()).find(index => index.key.technician === 1 && index.unique);
    assert.ok(index?.partialFilterExpression);
    assert.equal((await accept(await newReport())).status, 200);
    const second = await newReport();
    await assert.rejects(Intervention.findByIdAndUpdate(second._id, {
        $set: { technician: tech1._id, status: "en_cours" },
        $push: { history: { status: "en_cours", actor: tech1._id, date: new Date() } }
    }), error => error.code === 11000);
    const unchanged = await Intervention.findById(second._id);
    assert.equal(unchanged.status, "a_prendre_en_charge");
    assert.equal(unchanged.history.length, 1);
});

test("lifecycle: starts, finishes and frees the active slot, keeping availability and dated history", async () => {
    const report = await newReport();
    assert.equal((await accept(report)).status, 200);
    const userBefore = JSON.stringify(await User.findById(tech1._id));
    const started = await changeStatus(report, "en_cours");
    assert.equal(started.status, 200);
    assert.equal(started.body.status, "en_cours");
    assert.equal(started.body.closedAt, null);
    const finished = await changeStatus(report, "terminee");
    assert.equal(finished.status, 200);
    assert.equal(finished.body.status, "terminee");
    assert.deepEqual(finished.body.history.map(entry => entry.status), ["a_prendre_en_charge", "affectee", "en_cours", "terminee"]);
    assert.equal(finished.body.closedAt, finished.body.history[3].date);
    assert.ok(finished.body.history.slice(1).every(entry => entry.actor === tech1._id.toString() && Number.isFinite(Date.parse(entry.date))));
    assert.equal(JSON.stringify(await User.findById(tech1._id)), userBefore);
    assert.equal((await accept(await newReport())).status, 200);
});

test("lifecycle: prevents skipping, repeating, reversing and reopening, without extra history", async () => {
    const report = await newReport();
    assert.equal((await changeStatus(report, "en_cours")).status, 404);
    assert.equal((await accept(report)).status, 200);
    for (const status of ["terminee", "affectee", "a_prendre_en_charge"]) {
        assert.equal((await changeStatus(report, status)).status, 409);
    }
    assert.equal((await Intervention.findById(report._id)).history.length, 2);
    assert.equal((await changeStatus(report, "en_cours")).status, 200);
    assert.equal((await changeStatus(report, "en_cours")).status, 409);
    assert.equal((await changeStatus(report, "terminee")).status, 200);
    const closed = JSON.stringify(await Intervention.findById(report._id));
    for (const status of ["en_cours", "affectee", "a_prendre_en_charge", "terminee"]) {
        assert.equal((await changeStatus(report, status)).status, 409);
    }
    assert.equal(JSON.stringify(await Intervention.findById(report._id)), closed);
});

test("lifecycle: validates input and protects transitions from clients and unassigned technicians", async () => {
    const report = await newReport();
    assert.equal((await accept(report)).status, 200);
    const url = `/api/interventions/${report._id}/statut`;
    for (const body of [undefined, {}, [], { status: "unknown" }, { status: 1 }, { status: null },
        { status: "en_cours", technician: tech2._id }, { status: "terminee", closedAt: "2000-01-01" },
        { status: "en_cours", history: [] }]) {
        assert.equal((await request("PATCH", url, tokens.tech1, body)).status, 400);
    }
    assert.equal((await changeStatus(report, "en_cours", tokens.tech2)).status, 404);
    assert.equal((await changeStatus(report, "en_cours", tokens.client)).status, 403);
    assert.equal((await changeStatus(report, "en_cours", null)).status, 401);
    assert.equal((await changeStatus({ _id: "bad" }, "en_cours")).status, 400);
    assert.equal((await changeStatus({ _id: new mongoose.Types.ObjectId() }, "en_cours")).status, 404);
    assert.equal((await Intervention.findById(report._id)).history.length, 2);
});

test("lifecycle: an unavailable assignee can finish, but remains unavailable afterward", async () => {
    const report = await newReport();
    assert.equal((await accept(report)).status, 200);
    assert.equal((await request("PATCH", "/api/techniciens/me/disponibilite", tokens.tech1, { available: false })).status, 200);
    assert.equal((await changeStatus(report, "en_cours")).status, 200);
    assert.equal((await changeStatus(report, "terminee")).status, 200);
    assert.equal((await User.findById(tech1._id)).available, false);
    const next = await newReport();
    assert.equal((await accept(next)).status, 409);
    await request("PATCH", "/api/techniciens/me/disponibilite", tokens.tech1, { available: true });
    assert.equal((await accept(next)).status, 200);
});

test("lifecycle race: duplicate starts/closures append each transition once", async () => {
    for (let round = 0; round < 10; round++) {
        const report = await newReport();
        assert.equal((await accept(report)).status, 200);
        for (const status of ["en_cours", "terminee"]) {
            const results = await Promise.all([changeStatus(report, status), changeStatus(report, status)]);
            assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
        }
        const stored = await Intervention.findById(report._id);
        assert.deepEqual(stored.history.map(entry => entry.status), ["a_prendre_en_charge", "affectee", "en_cours", "terminee"]);
        assert.equal(+stored.closedAt, +stored.history[3].date);
    }
});

test("notes: author and assignee can write while open and read the complete journal after closure", async () => {
    const report = await newReport();
    const first = await addNote(report, "  Client observation  ");
    assert.equal(first.status, 201);
    assert.equal(first.body.notes[0].text, "Client observation");
    assert.equal(first.body.notes[0].author, client._id.toString());
    assert.ok(Number.isFinite(Date.parse(first.body.notes[0].date)));
    assert.equal(first.body.history.length, 1);
    assert.equal((await accept(report)).status, 200);
    await User.findByIdAndUpdate(tech1._id, { available: false });
    const second = await addNote(report, "Technician observation", tokens.tech1);
    assert.equal(second.status, 201);
    assert.equal(second.body.notes[1].author, tech1._id.toString());
    assert.equal((await changeStatus(report, "en_cours")).status, 200);
    assert.equal((await addNote(report, "Work is underway")).status, 201);
    assert.equal((await changeStatus(report, "terminee")).status, 200);
    const closed = JSON.stringify(await Intervention.findById(report._id));
    assert.equal((await addNote(report, "Late client note")).status, 409);
    assert.equal((await addNote(report, "Late technician note", tokens.tech1)).status, 409);
    assert.equal(JSON.stringify(await Intervention.findById(report._id)), closed);
    for (const token of [tokens.client, tokens.tech1]) {
        const response = await request("GET", `/api/interventions/${report._id}`, token);
        assert.equal(response.status, 200);
        assert.equal(response.body.notes.length, 3);
        assert.deepEqual(response.body.history.map(entry => entry.status), ["a_prendre_en_charge", "affectee", "en_cours", "terminee"]);
    }
});

test("notes: validates trimmed 1–1000 length and rejects forged author/date/extra fields", async () => {
    const report = await newReport();
    const url = `/api/interventions/${report._id}/notes`;
    for (const body of [undefined, {}, [], { text: "" }, { text: " \n\t " }, { text: "x".repeat(1001) },
        { text: 10 }, { text: null }, { text: {} }, { text: "Valid", author: tech2._id },
        { text: "Valid", date: "2000-01-01" }, { text: "Valid", status: "terminee" }]) {
        assert.equal((await request("POST", url, tokens.client, body)).status, 400);
    }
    assert.equal((await Intervention.findById(report._id)).notes.length, 0);
    assert.equal((await addNote(report, "x")).status, 201);
    assert.equal((await addNote(report, "  " + "x".repeat(1000) + "  ")).status, 201);
    const stored = await Intervention.findById(report._id);
    assert.equal(stored.notes[1].text.length, 1000);
    assert.equal(stored.history.length, 1);
});

test("notes: hides interventions from foreign clients/unassigned technicians and requires authentication", async () => {
    const report = await newReport();
    assert.equal((await addNote(report, "Forbidden", tokens.otherClient)).status, 404);
    assert.equal((await addNote(report, "Forbidden", tokens.tech1)).status, 404);
    assert.equal((await accept(report)).status, 200);
    assert.equal((await addNote(report, "Forbidden", tokens.tech2)).status, 404);
    assert.equal((await addNote(report, "Forbidden", null)).status, 401);
    assert.equal((await addNote(report, "Forbidden", "invalid")).status, 401);
    assert.equal((await addNote({ _id: "bad" }, "Valid")).status, 400);
    assert.equal((await addNote({ _id: new mongoose.Types.ObjectId() }, "Valid")).status, 404);
    assert.equal((await Intervention.findById(report._id)).notes.length, 0);
});

test("notes race: concurrent participant appends are preserved without lost notes", async () => {
    const report = await newReport();
    assert.equal((await accept(report)).status, 200);
    const requests = [];
    for (let index = 0; index < 10; index++) {
        requests.push(addNote(report, `Client ${index}`));
        requests.push(addNote(report, `Technician ${index}`, tokens.tech1));
    }
    const responses = await Promise.all(requests);
    assert.ok(responses.every(response => response.status === 201));
    const stored = await Intervention.findById(report._id);
    assert.equal(stored.notes.length, 20);
    assert.equal(new Set(stored.notes.map(note => note.text)).size, 20);
    assert.equal(stored.history.length, 2);
});

test("notes race: closure and note appends serialize; no append commits after closure", async () => {
    for (let round = 0; round < 20; round++) {
        const report = await newReport();
        assert.equal((await accept(report)).status, 200);
        assert.equal((await changeStatus(report, "en_cours")).status, 200);
        assert.equal((await addNote(report, "Before closing")).status, 201);
        const jobs = [
            () => changeStatus(report, "terminee"),
            () => addNote(report, "Racing client note"),
            () => addNote(report, "Racing technician note", tokens.tech1)
        ];
        if (round % 2) jobs.reverse();
        const results = await Promise.all(jobs.map(job => job()));
        assert.equal(results.filter(result => result.status === 200).length, 1);
        assert.ok(results.every(result => [200, 201, 409].includes(result.status)));
        const stored = await Intervention.findById(report._id);
        assert.equal(stored.status, "terminee");
        assert.equal(stored.history.length, 4);
        assert.equal(stored.notes.length, 1 + results.filter(result => result.status === 201).length);
        const afterClosure = JSON.stringify(stored);
        const late = await Promise.all([addNote(report, "Definitely late"), addNote(report, "Definitely late", tokens.tech1)]);
        assert.ok(late.every(result => result.status === 409));
        assert.equal(JSON.stringify(await Intervention.findById(report._id)), afterClosure);
    }
});
