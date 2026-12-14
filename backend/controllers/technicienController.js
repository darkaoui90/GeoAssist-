const technicienService = require("../services/technicienService");

const updateAvailability = async (req, res, next) => {
    try {
        const result = await technicienService.updateAvailability(req.body, req.user._id);
        res.json(result);
    } catch (error) {
        next(error);
    }
};

const updatePosition = async (req, res, next) => {
    try {
        const result = await technicienService.updatePosition(req.body, req.user._id);
        res.json(result);
    } catch (error) {
        next(error);
    }
};

module.exports = { updateAvailability, updatePosition };
