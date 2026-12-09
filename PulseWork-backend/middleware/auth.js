const jwt = require("jsonwebtoken");
const User = require("../model/user");

// 1) must be logged in: valid "Authorization: Bearer <token>"
const verifyToken = async (req, res, next) => {
    try {
        const header = req.headers.authorization || "";
        const token = header.startsWith("Bearer ") ? header.slice(7) : null;
        if (!token) {
            return res.status(401).json({ error: "Authentication required" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id); // deleted users lose access immediately
        if (!user) {
            return res.status(401).json({ error: "Account no longer exists" });
        }

        req.user = user;
        next();
    } catch (error) {
        const message = error.name === "TokenExpiredError" ? "Session expired, please log in again" : "Invalid token";
        res.status(401).json({ error: message });
    }
};

// 2) must have one of these roles:  requireRole("admin")
const requireRole = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({ error: "You do not have permission to do this" });
    }
    next();
};

module.exports = { verifyToken, requireRole };