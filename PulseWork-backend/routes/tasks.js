const express = require("express");
const router = express.Router();
const {
    getTasks,
    getTaskById,
    createTask,
    updateTask,
    updateTaskStatus,
    deleteTask,
    submitReport,
} = require("../controllers/tasks");
const handleReportUpload = require("../middleware/reportUpload");
const { summarizeReport, answerReportQuestion } = require("../controllers/reportSummaryController");
const { verifyToken, requireRole } = require("../middleware/auth");

router.use(verifyToken); // every task route needs a logged-in user

router.get("/", getTasks);                 // admin: all tasks, employee: only their own (enforced in controller)
router.get("/:id", getTaskById);           // employee: only their own (enforced in controller)
router.post("/", requireRole("admin"), createTask);
router.post("/:id/report/ask", requireRole("admin"), answerReportQuestion);
router.post("/:id/report/summary", requireRole("admin"), summarizeReport);
router.post("/:id/report", requireRole("employee"), handleReportUpload, submitReport);
router.patch("/:id/status", requireRole("employee"), updateTaskStatus); // employee: own tasks only
router.put("/:id", requireRole("admin"), updateTask);
router.delete("/:id", requireRole("admin"), deleteTask);

module.exports = router;
