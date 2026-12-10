const mongoose = require("mongoose");
const pointSchema = require("./pointSchema");

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true,
        select: false
    },
    role: {
        type: String,
        enum: ["client", "technicien"],
        required: true
    },
    available: {
        type: Boolean,
        default: false
    },
    location: pointSchema,
    positionUpdatedAt: Date
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);