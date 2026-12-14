const express = require("express");
const siteController = require("../controllers/siteController");
const authenticate = require("../middlewares/authenticate");
const authorizeRoles = require("../middlewares/authorizeRoles");

const router = express.Router();

router.use(authenticate, authorizeRoles("client"));

router.get("/", siteController.getSites);

router.post("/", siteController.createSite);

router.patch("/:id", siteController.updateSite);

module.exports = router;