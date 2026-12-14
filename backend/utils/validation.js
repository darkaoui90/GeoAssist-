const mongoose = require("mongoose");
const ApiError = require("./ApiError");

const validateId = (id) => {
    if (!mongoose.isObjectIdOrHexString(id)) {
        throw new ApiError(400, "Invalid ID");
    }
};

const validateText = (value) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new ApiError(400, "Invalid text field");
    }
};

const validateFields = (data, allowed) => {
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        Object.keys(data).length === 0 ||
        Object.keys(data).some(key => !allowed.includes(key))) {
        throw new ApiError(400, "Invalid request fields");
    }
};

const validateLocation = (location) => {
    if (
        !location ||
        location.type !== "Point" ||
        !Array.isArray(location.coordinates) ||
        location.coordinates.length !== 2
    ) {
        throw new ApiError(400, "Invalid GeoJSON location");
    }

    const [lng, lat] = location.coordinates;
    if (
        !Number.isFinite(lng) || !Number.isFinite(lat) ||
        lng < -180 || lng > 180 || lat < -90 || lat > 90
    ) {
        throw new ApiError(400, "Invalid coordinates");
    }
};

const validateRadius = (radius) => {
    if (typeof radius !== "number" || !Number.isFinite(radius) || radius < 0.1 || radius > 50) {
        throw new ApiError(400, "Radius must be between 0.1 and 50 km");
    }
};

module.exports = { validateId, validateText, validateFields, validateLocation, validateRadius };
