
const path = require("path");

// Load environment variables before importing application modules.
require("dotenv").config({
    path: path.join(__dirname, "uploads", ".env"),
});
console.log("Pinecone config:", {
    apiKeySet: Boolean(process.env.PINECONE_API_KEY?.trim()),
    indexSet: Boolean(process.env.PINECONE_INDEX?.trim()),
});

const logger = require("./config/logger");

// Validate JWT configuration.
if (
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET.length < 32
) {
    console.error(
        "JWT_SECRET is missing or too short. Configure it in Render Environment Variables."
    );
    process.exit(1);
}

// Application configuration.
const aiConfig = require("./config/aiConfig");
const ai = aiConfig.status();

console.log(
    ai.error
        ? `AI assistant: ${ai.error}`
        : `AI assistant: ${ai.provider} | model ${ai.model} | key set: ${ai.keySet} | package installed: ${ai.sdkInstalled}`
);

// Core server modules.
const http = require("http");
const express = require("express");

const app = express();
const server = http.createServer(app);

// Application services.
const { initSocket } = require("./services/socket");
const mongoDB = require("./config/dbConfig");

// Routes.
const authRoutes = require("./routes/authRoutes");
const employeeRoutes = require("./routes/EmployeeRoutes");
const tasksassigned = require("./routes/tasks");
const fileRoutes = require("./routes/fileRoutes");
const aiRoutes = require("./routes/aiRoutes");
const teamRoutes = require("./routes/teamRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const projectRoutes = require("./routes/projectRoutes");
const messageRoutes = require("./routes/messageRoutes");
const projectSuggestionRoutes = require("./routes/projectSuggestionRoutes");
const meetingRoutes = require("./routes/meetingRoutes");

// Middleware.
const helmetconfig = require("./config/helmetConfig");
const corsconfig = require("./config/corsConfig");
const requestLogger = require("./middleware/requestLogger");

const PORT = process.env.PORT || 3000;

// Middleware.
app.use(corsconfig);
app.use(helmetconfig);
app.use(requestLogger);
app.use(express.json());

// Routes.
app.use("/api/auth", authRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/tasks", tasksassigned);
app.use("/api/files", fileRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/project-suggestions", projectSuggestionRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/meetings", meetingRoutes);

// Basic health endpoint.
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "OK",
        message: "PulseWorks API is running",
    });
});

// Start application.
const startServer = async () => {
    try {
        console.log("Connecting to MongoDB...");

        // Application must not start if MongoDB connection fails.
        await mongoDB();

        console.log("MongoDB connection successful.");

        // Initialize Socket.IO before listening.
        initSocket(server);

        server.listen(PORT, "0.0.0.0", () => {
            console.log(`PulseWorks API running on port ${PORT}`);
        });

    } catch (error) {
        console.error("APPLICATION STARTUP FAILED:");
        console.error(error);

        // Do not close Winston before reporting the original error.
        process.exit(1);
    }
};

server.on("error", (error) => {
    console.error("HTTP SERVER ERROR:", error);
    process.exit(1);
});

startServer();