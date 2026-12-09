const express = require("express");
const router = express.Router();
const { listTeams, myTeams, createTeam, updateTeam, deleteTeam } = require("../controllers/teamController");
const { verifyToken, requireRole } = require("../middleware/auth");

router.use(verifyToken);

router.get("/mine", requireRole("employee"), myTeams); // must stay above "/:id"
router.get("/", requireRole("admin"), listTeams);
router.post("/", requireRole("admin"), createTeam);
router.put("/:id", requireRole("admin"), updateTeam);
router.delete("/:id", requireRole("admin"), deleteTeam);

module.exports = router;
