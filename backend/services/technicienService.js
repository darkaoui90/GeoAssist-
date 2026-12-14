const User = require("../models/User");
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

module.exports = { updateAvailability, updatePosition };
