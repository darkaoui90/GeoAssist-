const interventionService = require("../services/interventionService");

const createIntervention = async (req, res, next) => {
    try {
        const intervention = await interventionService.createIntervention(req.body, req.user._id);
        res.status(201).json(intervention);
    } catch (error) {
        next(error);
    }
};

const getInterventions = async (req, res, next) => {
    try {
        const interventions = await interventionService.getInterventions(req.query, req.user);
        res.json(interventions);
    } catch (error) {
        next(error);
    }
};

const getIntervention = async (req, res, next) => {
    try {
        const intervention = await interventionService.getIntervention(req.params.id, req.user);
        res.json(intervention);
    } catch (error) {
        next(error);
    }
};

const getNearbyInterventions = async (req, res, next) => {
    try {
        const interventions = await interventionService.getNearbyInterventions(req.query.radius, req.user);
        res.json(interventions);
    } catch (error) {
        next(error);
    }
};

const acceptIntervention = async (req, res, next) => {
    try {
        const intervention = await interventionService.acceptIntervention(req.params.id, req.body, req.user);
        res.json(intervention);
    } catch (error) {
        next(error);
    }
};

const updateInterventionStatus = async (req, res, next) => {
    try {
        const intervention = await interventionService.updateInterventionStatus(req.params.id, req.body, req.user._id);
        res.json(intervention);
    } catch (error) {
        next(error);
    }
};

const addInterventionNote = async (req, res, next) => {
    try {
        const intervention = await interventionService.addInterventionNote(req.params.id, req.body, req.user);
        res.status(201).json(intervention);
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createIntervention, getInterventions, getIntervention, getNearbyInterventions,
    acceptIntervention, updateInterventionStatus, addInterventionNote
};
