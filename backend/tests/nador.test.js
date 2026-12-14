const { test } = require("node:test");
const assert = require("node:assert/strict");
const { geography, pointFor } = require("../seed/nadorData");

// Ray casting: independently verify that each supplied demo anchor is inside
// its polygon. This checks our fixtures, not the boundary's official accuracy.
const inRing = ([x, y], ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) {
            inside = !inside;
        }
    }
    return inside;
};

test("Nador reference has 13 distinct sectors, valid polygon rings and interior Point anchors", () => {
    assert.equal(geography.type, "FeatureCollection");
    assert.equal(geography.features.length, 13);
    assert.equal(new Set(geography.features.map(feature => feature.properties.code)).size, 13);
    for (const feature of geography.features) {
        assert.equal(feature.geometry.type, "Polygon");
        assert.ok(feature.properties.name_fr);
        assert.ok(feature.properties.name_ar);
        assert.equal(feature.properties.boundary_status, "unverified");
        for (const ring of feature.geometry.coordinates) {
            assert.ok(ring.length >= 4);
            assert.deepEqual(ring[0], ring.at(-1));
            for (const [longitude, latitude] of ring) {
                assert.ok(Number.isFinite(longitude) && longitude >= -180 && longitude <= 180);
                assert.ok(Number.isFinite(latitude) && latitude >= -90 && latitude <= 90);
            }
        }
        const point = pointFor(feature);
        assert.equal(point.type, "Point");
        const [outer, ...holes] = feature.geometry.coordinates;
        assert.equal(inRing(point.coordinates, outer), true);
        assert.equal(holes.some(hole => inRing(point.coordinates, hole)), false);
    }
});
