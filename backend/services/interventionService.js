const Intervention = require("../models/Intervention");
const Secteur = require("../models/Secteur");
const ApiError = require("../utils/ApiError");
const { validateId, validateText, validateFields, validateLocation } = require("../utils/validation");
const { nadorSectorCodes } = require("../config/nador");
const withSiteTransaction = require("./siteTransaction");

const createIntervention = async (data, clientId) => {
    validateFields(data, ["title", "description", "site"]);
    validateText(data.title);
    validateText(data.description);
    validateId(data.site);

    return await withSiteTransaction(data.site, clientId, async (site, session) => {
        const secteur = await Secteur.findById(site.secteur).session(session);
        if (!secteur) throw new ApiError(404, "Sector not found");
        if (!secteur.active) throw new ApiError(400, "Sector is inactive");

        const [intervention] = await Intervention.create([{
            title: data.title,
            description: data.description,
            client: clientId,
            site: site._id,
            secteur: site.secteur,
            location: {
                type: "Point",
                coordinates: [...site.location.coordinates]
            },
            status: "a_prendre_en_charge",
            history: [{ status: "a_prendre_en_charge", actor: clientId }]
        }], { session });

        return intervention;
    });
};

const accessFilter = (user) => {
    if (user.role === "client") return { client: user._id };
    if (user.role === "technicien") return { technician: user._id };
    throw new ApiError(403, "Access forbidden");
};

const getInterventions = async (query, user) => {
    const filter = accessFilter(user);
    if (query.status !== undefined) {
        const statuses = Intervention.schema.path("status").enumValues;
        if (typeof query.status !== "string" || !statuses.includes(query.status)) {
            throw new ApiError(400, "Invalid status filter");
        }
        filter.status = query.status;
    }
    if (query.secteur !== undefined) {
        validateId(query.secteur);
        filter.secteur = query.secteur;
    }

    return await Intervention.find(filter)
        .populate("site", "name address")
        .populate("secteur", "code label active")
        .sort({ createdAt: -1, _id: -1 });
};

const getIntervention = async (id, user) => {
    validateId(id);
    const intervention = await Intervention.findOne({ _id: id, ...accessFilter(user) })
        .populate("site", "name address")
        .populate("secteur", "code label active");

    // Hide the existence of another user's intervention.
    if (!intervention) throw new ApiError(404, "Intervention not found");
    return intervention;
};

const getNearbyInterventions = async (radius, technician) => {
    // HTTP query values are strings. Reject repeated values and non-decimal input.
    if (typeof radius !== "string" || !/^\d+(\.\d+)?$/.test(radius)) {
        throw new ApiError(400, "Radius must be between 0.1 and 50 km");
    }
    const radiusKm = Number(radius);
    if (!Number.isFinite(radiusKm) || radiusKm < 0.1 || radiusKm > 50) {
        throw new ApiError(400, "Radius must be between 0.1 and 50 km");
    }
    if (!technician.available) throw new ApiError(409, "Technician is unavailable");
    if (!technician.location) throw new ApiError(409, "Save a position before searching");
    validateLocation(technician.location);

    const busy = await Intervention.exists({
        technician: technician._id, status: { $in: ["affectee", "en_cours"] }
    });
    if (busy) throw new ApiError(409, "Technician already has an active mission");

    const sectors = await Secteur.find({ code: { $in: nadorSectorCodes } }).select("_id");
    return await Intervention.aggregate([
        { $geoNear: {
            near: { type: "Point", coordinates: [...technician.location.coordinates] },
            key: "location",
            distanceField: "distanceMeters",
            maxDistance: radiusKm * 1000,
            spherical: true,
            query: {
                status: "a_prendre_en_charge",
                technician: null,
                secteur: { $in: sectors.map(sector => sector._id) }
            }
        } },
        // $geoNear already orders results from nearest to farthest.
        { $limit: 5 },
        { $lookup: { from: "sites", localField: "site", foreignField: "_id", as: "siteInfo" } },
        { $lookup: { from: "secteurs", localField: "secteur", foreignField: "_id", as: "sectorInfo" } },
        { $project: {
            _id: 1,
            title: 1,
            siteName: { $ifNull: [{ $arrayElemAt: ["$siteInfo.name", 0] }, null] },
            secteur: {
                _id: { $arrayElemAt: ["$sectorInfo._id", 0] },
                code: { $arrayElemAt: ["$sectorInfo.code", 0] },
                label: { $arrayElemAt: ["$sectorInfo.label", 0] }
            },
            distanceKm: { $divide: ["$distanceMeters", 1000] }
        } }
    ]);
};

module.exports = { createIntervention, getInterventions, getIntervention, getNearbyInterventions };
