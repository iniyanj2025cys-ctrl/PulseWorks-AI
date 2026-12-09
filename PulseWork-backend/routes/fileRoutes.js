const express = require("express");
const router = express.Router();

const upload = require("../middleware/uploadMiddleware.js");
const { uploadFile } = require("../controllers/fileController");
const { verifyToken } = require("../middleware/auth");

router.post("/", verifyToken, upload.single("file"), uploadFile);

module.exports = router;
