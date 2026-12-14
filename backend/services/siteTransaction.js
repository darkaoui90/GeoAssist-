const mongoose = require("mongoose");
const Site = require("../models/Site");
const ApiError = require("../utils/ApiError");

// Both site edits and reports write this document first. Concurrent transactions
// conflict here and MongoDB retries them with the latest committed data.
const withSiteTransaction = async (siteId, clientId, action) => {
    try {
        return await mongoose.connection.transaction(async (session) => {
            const site = await Site.findOneAndUpdate(
                { _id: siteId },
                { $inc: { __v: 1 } },
                { returnDocument: "after", session, timestamps: false }
            );

            if (!site) throw new ApiError(404, "Site not found");
            if (!site.client.equals(clientId)) {
                throw new ApiError(403, "Access forbidden");
            }

            return await action(site, session);
        });
    } catch (error) {
        if (error.code === 20 || error.originalError?.code === 20) {
            throw new ApiError(503, "Site edits and reports require a MongoDB replica set");
        }
        throw error;
    }
};

module.exports = withSiteTransaction;
