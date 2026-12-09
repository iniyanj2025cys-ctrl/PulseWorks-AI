
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

const User = require("../model/user");
const Team = require("../model/team");
const { getEmployeeFor } = require("../utils/taskAccess");
const logger = require("../config/logger");

let io = null;

const allowedOrigins = (
    process.env.CLIENT_URL ||
    "http://localhost:5173,http://localhost:5174"
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const initSocket = (httpServer) => {
    io = new Server(httpServer, {
        cors: {
            origin: (origin, callback) => {
                // Allow requests without an Origin header.
                // Also allow localhost during development.
                const isLocalhost =
                    origin &&
                    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

                if (
                    !origin ||
                    allowedOrigins.includes(origin) ||
                    isLocalhost
                ) {
                    return callback(null, true);
                }

                return callback(new Error("Not allowed by CORS"));
            },
            methods: ["GET", "POST"],
        },
    });

    // Authenticate every socket connection.
    io.use(async (socket, next) => {
        try {
            const rawToken =
                socket.handshake.auth?.token ||
                socket.handshake.headers?.authorization ||
                "";

            const token = rawToken.startsWith("Bearer ")
                ? rawToken.slice(7)
                : rawToken;

            if (!token) {
                return next(new Error("Authentication required"));
            }

            if (!process.env.JWT_SECRET) {
                return next(new Error("JWT configuration is missing"));
            }

            const decoded = jwt.verify(
                token,
                process.env.JWT_SECRET
            );

            const user = await User.findById(decoded.id);

            if (!user) {
                return next(new Error("Account no longer exists"));
            }

            const employee = await getEmployeeFor(user);

            socket.user = user;
            socket.employeeId = employee
                ? String(employee._id)
                : null;

            next();
        } catch (error) {
            logger.warn("Socket authentication failed", {
                message: error.message,
            });

            next(new Error("Invalid or expired token"));
        }
    });

    // Handle successful connections.
    io.on("connection", async (socket) => {
        logger.info("Socket connected", {
            socketId: socket.id,
            employeeId: socket.employeeId,
        });

        if (socket.employeeId) {
            socket.join(`employee:${socket.employeeId}`);

            try {
                const teams = await Team.find({
                    $or: [
                        { members: socket.employeeId },
                        { leader: socket.employeeId },
                    ],
                })
                    .select("_id")
                    .lean();

                teams.forEach((team) => {
                    socket.join(`team:${team._id}`);
                });

                logger.info("Socket joined team rooms", {
                    employeeId: socket.employeeId,
                    teamCount: teams.length,
                });
            } catch (error) {
                logger.error("Socket team room join error", {
                    err: error,
                });
            }
        }
    });

    io.on("disconnect", (socket) => {
        logger.info("Socket disconnected", {
            socketId: socket.id,
        });
    });

    return io;
};

// Send an event to one employee.
const emitToEmployee = (employeeId, event, payload) => {
    if (!io || !employeeId) {
        return;
    }

    io.to(`employee:${String(employeeId)}`).emit(event, payload);
};

// Send an event to all members of a team.
const emitToTeam = (teamId, event, payload) => {
    if (!io || !teamId) {
        return;
    }

    io.to(`team:${String(teamId)}`).emit(event, payload);
};

module.exports = {
    initSocket,
    emitToEmployee,
    emitToTeam,
};