// Keep the supplied file unchanged. Polygons are for display, not Point fields.
const { geography } = require("../config/nador");

const pointFor = (feature) => ({
    type: "Point",
    coordinates: [feature.properties.anchor_lon, feature.properties.anchor_lat]
});

// Stable IDs let reruns recognize demo records even if a user edits their title/name.
const demoId = (number) => `67656f617373697374${String(number).padStart(6, "0")}`;

module.exports = { geography, pointFor, demoId };
