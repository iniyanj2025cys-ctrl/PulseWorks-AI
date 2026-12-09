const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../model/user");
const Team = require("../model/team");
const { getEmployeeFor } = require("../utils/taskAccess");

let io = null;

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173,http://localhost:5174")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const initSocket = (httpServer) => {
    io = new Server(httpServer, {
        cors: {
            origin: (origin, cb) => {
                if (!origin || allowedOrigins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
                    return cb(null, true);
                }
                return cb(new Error("Not allowed by CORS"));
            },
            methods: ["GET", "POST"],
        },
    });

    // Authenticate socket connections using the same JWT as the REST API
    io.use(async (socket, next) => {
        try {
            const raw = socket.handshake.auth?.token || socket.handshake.headers?.authorization || "";
            const token = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
            if (!token) return next(new Error("Authentication required"));

            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.id);
            if (!user) return next(new Error("Account no longer exists"));

            const employee = await getEmployeeFor(user);
            socket.user = user;
            socket.employeeId = employee ? String(employee._id) : null;
            next();
        } catch {
            next(new Error("Invalid or expired token"));
        }
    });

    io.on("connection", async (socket) => {
        if (socket.employeeId) {
            socket.join(`employee:${socket.employeeId}`);
            try {
                const teams = await Team.find({ $or: [{ members: socket.employeeId }, { leader: socket.employeeId }] }).select("_id").lean();
                teams.forEach((t) => socket.join(`team:${t._id}`));
            } catch (err) {
                console.error("Socket team room join error:", err.message);
            }
        }
    });

    return io;
};

const emitToEmployee = (employeeId, event, payload) => {
    if (!io || !employeeId) return;
    io.to(`employee:${String(employeeId)}`).emit(event, payload);
};

const emitToTeam = (teamId, event, payload) => {
    if (!io || !teamId) return;
    io.to(`team:${String(teamId)}`).emit(event, payload);
};

module.exports = { initSocket, emitToEmployee, emitToTeam };
