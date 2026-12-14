const Secteur = require("../models/Secteur");

const getSecteurs = async (active) => {
    const filter = {};

    if (active !== undefined) {
        filter.active = active;
    }

    return await Secteur.find(filter);
};

module.exports = { getSecteurs };