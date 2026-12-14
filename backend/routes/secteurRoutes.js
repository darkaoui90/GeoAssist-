const express = require("express");
const secteurController = require("../controllers/secteurController");
const authenticate = require("../middlewares/authenticate");
const authorizeRoles = require("../middlewares/authorizeRoles");

const router = express.Router();

router.use(authenticate, authorizeRoles("client"));

router.get("/", secteurController.getSecteurs);

module.exports = router;