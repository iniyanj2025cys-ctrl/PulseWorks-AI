const express = require("express");
const rateLimit = require("express-rate-limit");
const { chat, summarize, performanceTracker } = require("../controllers/aiController");
const { verifyToken, requireRole } = require("../middleware/auth");

const router = express.Router();

// AI calls cost money: 20 per minute per logged-in user
const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    keyGenerator: (req) => String(req.user?._id || req.ip),
    validate: { keyGeneratorIpFallback: false },
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many AI requests, please wait a minute" },
});

router.use(verifyToken, aiLimiter);

router.post("/chat", chat);                                // admin + employee
router.post("/summarize", requireRole("admin"), summarize); // admin only
router.post("/performance", requireRole("admin"), performanceTracker); // admin only

module.exports = router;
