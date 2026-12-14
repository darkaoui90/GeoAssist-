const express = require("express");
const controller = require("../controllers/statistiqueController");
const authenticate = require("../middlewares/authenticate");
const authorizeRoles = require("../middlewares/authorizeRoles");

const router = express.Router();
router.use(authenticate, authorizeRoles("client"));
router.get("/secteurs", controller.getSectorStatistics);

module.exports = router;
