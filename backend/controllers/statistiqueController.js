const statistiqueService = require("../services/statistiqueService");

const getSectorStatistics = async (req, res, next) => {
    try {
        const statistics = await statistiqueService.getSectorStatistics(req.query, req.user._id);
        res.json(statistics);
    } catch (error) {
        next(error);
    }
};

module.exports = { getSectorStatistics };
