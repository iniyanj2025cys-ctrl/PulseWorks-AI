const express = require("express");
const router = express.Router();
const { listProjects, createProject, updateProject, deleteProject } = require("../controllers/projectController");
const { verifyToken, requireRole } = require("../middleware/auth");

router.use(verifyToken);

router.get("/", listProjects);
router.post("/", requireRole("admin"), createProject);
router.put("/:id", requireRole("admin"), updateProject);
router.delete("/:id", requireRole("admin"), deleteProject);

module.exports = router;
