const express = require("express");
const router = express.Router();
const { list, markRead, markAllRead } = require("../controllers/notificationController");
const { verifyToken, requireRole } = require("../middleware/auth");

router.use(verifyToken, requireRole("employee"));

router.get("/", list);
router.patch("/read-all", markAllRead); // must stay above "/:id/read"
router.patch("/:id/read", markRead);

module.exports = router;
