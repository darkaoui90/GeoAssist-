const mongoose = require("mongoose");
const pointSchema = require("./pointSchema");

const interventionSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        required: true,
        trim: true
    },
    client: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    site: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Site",
        required: true
    },
    secteur: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Secteur",
        required: true
    },
    technician: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    location: {
        type: pointSchema,
        required: true
    },
    status: {
        type: String,
        enum: [
            "a_prendre_en_charge",
            "affectee",
            "en_cours",
            "terminee"
        ],
        default: "a_prendre_en_charge"
    },
    notes: [{
        text: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 1000
        },
        author: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        date: {
            type: Date,
            default: Date.now
        }
    }],
    history: [{
        status: String,
        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        date: {
            type: Date,
            default: Date.now
        }
    }],
    closedAt: {
        type: Date,
        default: null
    }
}, { timestamps: true });

interventionSchema.index({ site: 1 });

interventionSchema.index({ location: "2dsphere" });

interventionSchema.index(
    { technician: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: { $in: ["affectee", "en_cours"] },
            technician: { $type: "objectId" }
        }
    }
);

module.exports = mongoose.model(
    "Intervention",
    interventionSchema
);