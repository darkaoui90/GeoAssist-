const { validateId, validateText, validateFields, validateLocation } = require("../utils/validation");
const withSiteTransaction = require("./siteTransaction");
const Site = require("../models/Site");
const Secteur = require("../models/Secteur");
const Intervention = require("../models/Intervention");
const ApiError = require("../utils/ApiError");

const checkSecteur = async (secteurId, session = null) => {
    validateId(secteurId);

    const secteur = await Secteur.findById(secteurId).session(session);

    if (!secteur) {
        throw new ApiError(404, "Sector not found");
    }

    if (!secteur.active) {
        throw new ApiError(400, "Sector is inactive");
    }
};

// GET MY SITES
const getSites = async (clientId) => {
    return await Site.find({
        client: clientId
    }).populate("secteur", "code label active");
};

// CREATE SITE
const createSite = async (data, clientId) => {
    validateFields(data, ["name", "address", "secteur", "location"]);

    const { name, address, secteur, location } = data;

    validateText(name);
    validateText(address);
    validateLocation(location);

    await checkSecteur(secteur);

    const site = await Site.create({
        name,
        address,
        secteur,
        location,
        client: clientId
    });

    return site;
};

// UPDATE SITE
const updateSite = async (siteId, data, clientId) => {
    validateId(siteId);
    validateFields(data, ["name", "address", "secteur", "location"]);

    return await withSiteTransaction(siteId, clientId, async (site, session) => {
        if (data.name !== undefined) {
            validateText(data.name);
        }

        if (data.address !== undefined) {
            validateText(data.address);
        }

        if (data.secteur !== undefined) {
            validateId(data.secteur);
        }

        if (data.location !== undefined) {
            validateLocation(data.location);
        }

        const sectorChanged =
            data.secteur !== undefined &&
            data.secteur.toString() !== site.secteur.toString();

        const locationChanged =
            data.location !== undefined &&
            data.location.coordinates.some(
                (value, index) =>
                    value !== site.location.coordinates[index]
            );

        if (sectorChanged || locationChanged) {
            const hasIntervention = await Intervention.exists({
                site: siteId
            }).session(session);

            if (hasIntervention) {
                throw new ApiError(
                    409,
                    "Sector and location cannot be changed after an intervention"
                );
            }
        }

        if (sectorChanged) {
            await checkSecteur(data.secteur, session);
            site.secteur = data.secteur;
        }

        if (locationChanged) {
            site.location = data.location;
        }

        if (data.name !== undefined) {
            site.name = data.name;
        }

        if (data.address !== undefined) {
            site.address = data.address;
        }

        return await site.save({ session });
    });
};

module.exports = {
    getSites,
    createSite,
    updateSite
};
