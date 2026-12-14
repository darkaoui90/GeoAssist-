const secteurService = require("../services/secteurService");

const getSecteurs = async (req, res, next) => {
    try {
        const { active } = req.query;

        if (
            active !== undefined &&
            active !== "true" &&
            active !== "false"
        ) {
            return res.status(400).json({
                message: "Invalid active filter"
            });
        }

        const filter = active === undefined
            ? undefined
            : active === "true";

        const secteurs = await secteurService.getSecteurs(filter);

        res.status(200).json(secteurs);

    } catch (error) {
        next(error);
    }
};

module.exports = { getSecteurs };