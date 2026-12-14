const fs = require("node:fs");
const path = require("node:path");

const geography = JSON.parse(fs.readFileSync(
    path.join(__dirname, "../../data/nador-sectors.geojson"), "utf8"
));
const nadorSectorCodes = geography.features.map(feature => feature.properties.code);

module.exports = { geography, nadorSectorCodes };
