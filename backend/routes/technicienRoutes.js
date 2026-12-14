const express = require("express");
const controller = require("../controllers/technicienController");
const authenticate = require("../middlewares/authenticate");
const authorizeRoles = require("../middlewares/authorizeRoles");

const router = express.Router();
router.use(authenticate, authorizeRoles("technicien"));
router.patch("/me/disponibilite", controller.updateAvailability);
router.patch("/me/position", controller.updatePosition);

module.exports = router;
