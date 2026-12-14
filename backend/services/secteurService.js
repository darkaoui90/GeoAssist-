const Secteur = require("../models/Secteur");
const { nadorSectorCodes } = require("../config/nador");

const getSecteurs = async (active) => {
    const filter = {};

    if (active !== undefined) {
        filter.active = active;
    }

    return await Secteur.find(filter);
};

const getNadorSectorIds = async () => {
    const sectors = await Secteur.find({ code: { $in: nadorSectorCodes } }).select("_id");
    return sectors.map(sector => sector._id);
};

module.exports = { getSecteurs, getNadorSectorIds };
