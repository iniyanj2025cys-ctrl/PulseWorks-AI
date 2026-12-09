const express = require("express");
const router = express.Router();
const { listSuggestions, createSuggestion, reviewSuggestion } = require("../controllers/projectSuggestionController");
const { verifyToken, requireRole } = require("../middleware/auth");

router.use(verifyToken);
router.get("/", listSuggestions);
router.post("/", requireRole("employee"), createSuggestion);
router.patch("/:id/review", requireRole("admin"), reviewSuggestion);

module.exports = router;
