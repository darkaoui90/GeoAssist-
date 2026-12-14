const express = require("express");
const controller = require("../controllers/interventionController");
const authenticate = require("../middlewares/authenticate");
const authorizeRoles = require("../middlewares/authorizeRoles");

const router = express.Router();
router.use(authenticate, authorizeRoles("client", "technicien"));
router.post("/", authorizeRoles("client"), controller.createIntervention);
router.get("/", controller.getInterventions);
router.get("/proches", authorizeRoles("technicien"), controller.getNearbyInterventions);
router.patch("/:id/prise-en-charge", authorizeRoles("technicien"), controller.acceptIntervention);
router.patch("/:id/statut", authorizeRoles("technicien"), controller.updateInterventionStatus);
router.post("/:id/notes", controller.addInterventionNote);
router.get("/:id", controller.getIntervention);

module.exports = router;
