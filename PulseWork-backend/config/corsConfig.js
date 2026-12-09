const cors = require("cors");

const allowed = (process.env.CLIENT_URL || "https://pulse-works-ai-red.vercel.app/")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

// only your frontend may call the API (set CLIENT_URL in .env for production)
const corsConfig = cors({
    origin: (origin, cb) => {
        if (!origin || allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
            return cb(null, true);
        }
        return cb(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    optionsSuccessStatus: 204,
});

module.exports = corsConfig;
