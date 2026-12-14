const Intervention = require("../models/Intervention");
const Secteur = require("../models/Secteur");
const ApiError = require("../utils/ApiError");
const { validateId, validateText, validateFields, validateRadius } = require("../utils/validation");
const { checkTechnicianEligibility } = require("./technicienService");
const { nadorSectorCodes } = require("../config/nador");
const withSiteTransaction = require("./siteTransaction");

const getNadorSectorIds = async () => {
    const sectors = await Secteur.find({ code: { $in: nadorSectorCodes } }).select("_id");
    return sectors.map(sector => sector._id);
};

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
    validateRadius(radiusKm);
    await checkTechnicianEligibility(technician);

    const sectorIds = await getNadorSectorIds();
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
                secteur: { $in: sectorIds }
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

const acceptIntervention = async (id, data, technician) => {
    validateId(id);
    validateFields(data, ["radius"]);
    validateRadius(data.radius);
    await checkTechnicianEligibility(technician);
    const sectorIds = await getNadorSectorIds();

    let intervention;
    try {
        intervention = await Intervention.findOneAndUpdate({
            _id: id,
            status: "a_prendre_en_charge",
            technician: null,
            secteur: { $in: sectorIds },
            // $centerSphere takes radians: km divided by Earth's radius in km.
            location: { $geoWithin: { $centerSphere: [
                [...technician.location.coordinates], data.radius / 6378.1
            ] } }
        }, {
            $set: { technician: technician._id, status: "affectee" },
            $push: { history: { status: "affectee", actor: technician._id, date: new Date() } }
        }, { returnDocument: "after", runValidators: true });
    } catch (error) {
        // The unique partial index is the final guard against two active missions.
        if (error.code === 11000) throw new ApiError(409, "Technician already has an active mission");
        throw error;
    }
    if (!intervention) {
        if (!await Intervention.exists({ _id: id })) throw new ApiError(404, "Intervention not found");
        throw new ApiError(409, "Intervention is unavailable or outside the selected Nador radius");
    }
    return intervention;
};

const updateInterventionStatus = async (id, data, technicianId) => {
    validateId(id);
    validateFields(data, ["status"]);
    if (typeof data.status !== "string" || !Intervention.schema.path("status").enumValues.includes(data.status)) {
        throw new ApiError(400, "Invalid status");
    }
    const previousStatus = { en_cours: "affectee", terminee: "en_cours" }[data.status];
    if (!previousStatus) throw new ApiError(409, "Invalid status transition");

    const date = new Date();
    const changes = { status: data.status };
    if (data.status === "terminee") changes.closedAt = date;
    const intervention = await Intervention.findOneAndUpdate({
        _id: id, technician: technicianId, status: previousStatus
    }, {
        $set: changes,
        $push: { history: { status: data.status, actor: technicianId, date } }
    }, { returnDocument: "after", runValidators: true });

    if (!intervention) {
        if (!await Intervention.exists({ _id: id, technician: technicianId })) {
            throw new ApiError(404, "Intervention not found");
        }
        throw new ApiError(409, "Invalid status transition");
    }
    return intervention;
};

const addInterventionNote = async (id, data, user) => {
    validateId(id);
    validateFields(data, ["text"]);
    validateText(data.text);
    const text = data.text.trim();
    if (text.length > 1000) throw new ApiError(400, "Notes must contain 1 to 1000 characters");

    const participant = { _id: id, ...accessFilter(user) };
    const intervention = await Intervention.findOneAndUpdate({
        ...participant, status: { $ne: "terminee" }
    }, {
        $push: { notes: { text, author: user._id, date: new Date() } }
    }, { returnDocument: "after", runValidators: true });
    if (!intervention) {
        if (!await Intervention.exists(participant)) throw new ApiError(404, "Intervention not found");
        throw new ApiError(409, "Cannot add notes after completion");
    }
    return intervention;
};

module.exports = {
    createIntervention, getInterventions, getIntervention, getNearbyInterventions,
    acceptIntervention, updateInterventionStatus, addInterventionNote
};
