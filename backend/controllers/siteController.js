const siteService = require("../services/siteService");

const getSites = async (req, res, next) => {
    try {
        const sites = await siteService.getSites(req.user._id);

        res.status(200).json(sites);

    } catch (error) {
        next(error);
    }
};

const createSite = async (req, res, next) => {
    try {
        const site = await siteService.createSite(
            req.body,
            req.user._id
        );

        res.status(201).json(site);

    } catch (error) {
        next(error);
    }
};

const updateSite = async (req, res, next) => {
    try {
        const site = await siteService.updateSite(
            req.params.id,
            req.body,
            req.user._id
        );

        res.status(200).json(site);

    } catch (error) {
        next(error);
    }
};

module.exports = {
    getSites,
    createSite,
    updateSite
};