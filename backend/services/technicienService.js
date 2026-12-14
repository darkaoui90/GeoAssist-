const User = require("../models/User");
const Intervention = require("../models/Intervention");
const ApiError = require("../utils/ApiError");
const { validateFields, validateLocation } = require("../utils/validation");

const updateAvailability = async (data, technicianId) => {
    validateFields(data, ["available"]);
    if (typeof data.available !== "boolean") {
        throw new ApiError(400, "Availability must be a boolean");
    }

    // Update only this field. An existing mission is never changed or cancelled.
    const user = await User.findOneAndUpdate(
        { _id: technicianId, role: "technicien" },
        { $set: { available: data.available } },
        { returnDocument: "after", runValidators: true }
    );
    if (!user) throw new ApiError(404, "Technician not found");
    return { available: user.available };
};

const updatePosition = async (data, technicianId) => {
    validateFields(data, ["location"]);
    validateLocation(data.location);

    const user = await User.findOneAndUpdate(
        { _id: technicianId, role: "technicien" },
        { $set: {
            location: { type: "Point", coordinates: [...data.location.coordinates] },
            positionUpdatedAt: new Date()
        } },
        { returnDocument: "after", runValidators: true }
    );
    if (!user) throw new ApiError(404, "Technician not found");
    return { location: user.location, positionUpdatedAt: user.positionUpdatedAt };
};

const checkTechnicianEligibility = async (technician) => {
    if (technician.role !== "technicien") throw new ApiError(403, "Access forbidden");
    if (!technician.available) throw new ApiError(409, "Technician is unavailable");
    if (!technician.location) throw new ApiError(409, "Save a position before searching or accepting");
    validateLocation(technician.location);
    const busy = await Intervention.exists({
        technician: technician._id, status: { $in: ["affectee", "en_cours"] }
    });
    if (busy) throw new ApiError(409, "Technician already has an active mission");
};

module.exports = { updateAvailability, updatePosition, checkTechnicianEligibility };
