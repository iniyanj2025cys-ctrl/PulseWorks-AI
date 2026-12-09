const express = require("express");
const router = express.Router();
const { listMessages, sendMessage } = require("../controllers/messageController");
const { verifyToken } = require("../middleware/auth");

router.use(verifyToken);

router.get("/:teamId", listMessages);
router.post("/:teamId", sendMessage);

module.exports = router;
