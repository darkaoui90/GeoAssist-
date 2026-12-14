const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Intervention = require("../models/Intervention");
const Secteur = require("../models/Secteur");
const { acceptIntervention, updateInterventionStatus } = require("../services/interventionService");
const { checkTechnicianEligibility } = require("../services/technicienService");
const { geography, pointFor } = require("../seed/nadorData");

const technician = () => ({ _id: new mongoose.Types.ObjectId(), role: "technicien",
    available: true, location: pointFor(geography.features[6]) });

test("unit: valid assignment prepares technician, status and dated history in one conditional update", async (t) => {
    const tech = technician();
    const id = new mongoose.Types.ObjectId();
    const saved = { _id: id, status: "affectee" };
    t.mock.method(Intervention, "exists", async () => false);
    t.mock.method(Secteur, "find", () => ({ select: async () => [{ _id: new mongoose.Types.ObjectId() }] }));
    let updateSeen = false;
    t.mock.method(Intervention, "findOneAndUpdate", async (filter, update) => {
        updateSeen = true;
        assert.equal(filter.status, "a_prendre_en_charge");
        assert.equal(filter.technician, null);
        assert.equal(update.$set.status, "affectee");
        assert.equal(update.$set.technician, tech._id);
        assert.equal(update.$push.history.status, "affectee");
        assert.equal(update.$push.history.actor, tech._id);
        assert.ok(update.$push.history.date instanceof Date);
        return saved;
    });
    assert.equal(await acceptIntervention(id, { radius: 10 }, tech), saved);
    assert.equal(updateSeen, true);
});

for (const state of ["unavailable", "busy"]) {
    test(`unit: ${state} technician cannot accept a new mission`, async (t) => {
        const tech = technician();
        if (state === "unavailable") tech.available = false;
        t.mock.method(Intervention, "exists", async () => state === "busy");
        await assert.rejects(checkTechnicianEligibility(tech), error => error.statusCode === 409);
    });
}

test("unit: an assigned but unstarted intervention cannot be completed", async (t) => {
    const tech = technician();
    const id = new mongoose.Types.ObjectId();
    const stored = { technician: tech._id, status: "affectee" };
    let updateSeen = false;
    t.mock.method(Intervention, "findOneAndUpdate", async (filter) => {
        updateSeen = true;
        assert.equal(filter.technician, stored.technician);
        assert.equal(filter.status, "en_cours");
        // Simulate the database rejecting a condition that does not match.
        return filter.status === stored.status ? stored : null;
    });
    t.mock.method(Intervention, "exists", async () => true);
    await assert.rejects(updateInterventionStatus(id, { status: "terminee" }, tech._id),
        error => error.statusCode === 409);
    assert.equal(updateSeen, true);
    assert.equal(stored.status, "affectee");
});

test("unit: unique active-mission index errors become assignment conflicts", async (t) => {
    t.mock.method(Intervention, "exists", async () => false);
    t.mock.method(Secteur, "find", () => ({ select: async () => [{ _id: new mongoose.Types.ObjectId() }] }));
    t.mock.method(Intervention, "findOneAndUpdate", async () => { throw Object.assign(new Error("Duplicate"), { code: 11000 }); });
    await assert.rejects(acceptIntervention(new mongoose.Types.ObjectId(), { radius: 10 }, technician()),
        error => error.statusCode === 409 && /active mission/.test(error.message));
});
