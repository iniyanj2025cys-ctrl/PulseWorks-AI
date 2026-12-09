const express = require("express");
const { verifyToken } = require("../middleware/auth");
const { listMeetings, createMeeting, updateMeetLink } = require("../controllers/meetingController");

const router = express.Router();
router.use(verifyToken);
router.get("/", listMeetings);
router.post("/", createMeeting);
router.patch("/:id/meet-link", updateMeetLink);

module.exports = router;
