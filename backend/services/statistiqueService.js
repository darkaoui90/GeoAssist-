const Intervention = require("../models/Intervention");
const ApiError = require("../utils/ApiError");
const { getNadorSectorIds } = require("./secteurService");

const parsePeriodDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new ApiError(400, "Dates must use YYYY-MM-DD");
    }
    const date = new Date(value + "T00:00:00.000Z");
    // JavaScript can normalize February 30 into March; reject that too.
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new ApiError(400, "Invalid calendar date");
    }
    return date;
};

const getSectorStatistics = async (query, clientId) => {
    if (Object.keys(query).some(key => !["startDate", "endDate"].includes(key))) {
        throw new ApiError(400, "Invalid statistics filters");
    }
    const match = { client: clientId };
    if (query.startDate !== undefined || query.endDate !== undefined) {
        const start = parsePeriodDate(query.startDate);
        const end = parsePeriodDate(query.endDate);
        if (start > end) throw new ApiError(400, "Start date must not be after end date");
        end.setUTCDate(end.getUTCDate() + 1);
        match.createdAt = { $gte: start, $lt: end };
    }
    match.secteur = { $in: await getNadorSectorIds() };

    return await Intervention.aggregate([
        { $match: match },
        { $group: {
            _id: "$secteur",
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ["$status", "terminee"] }, 1, 0] } },
            averageResolutionMinutes: { $avg: { $cond: [
                { $eq: ["$status", "terminee"] },
                { $divide: [{ $subtract: ["$closedAt", "$createdAt"] }, 60000] },
                null
            ] } }
        } },
        { $lookup: { from: "secteurs", localField: "_id", foreignField: "_id", as: "sector" } },
        { $project: {
            _id: 0,
            secteur: {
                _id: "$_id",
                code: { $arrayElemAt: ["$sector.code", 0] },
                label: { $arrayElemAt: ["$sector.label", 0] }
            },
            total: 1,
            completed: 1,
            averageResolutionMinutes: 1
        } },
        { $sort: { "secteur.code": 1 } }
    ]);
};

module.exports = { getSectorStatistics };
