const path = require("path");
require("dotenv").config({
    path: path.join(__dirname, "uploads", ".env"),
});


if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    console.error("JWT_SECRET is missing or too short (use at least 32 random characters) in uploads/.env");
    process.exit(1);
}

console.log("Cloudinary Cloud Name:", !!process.env.CLOUDINARY_CLOUD_NAME);
console.log("Cloudinary API Key:", !!process.env.CLOUDINARY_API_KEY);
console.log("Cloudinary API Secret:", !!process.env.CLOUDINARY_API_SECRET);

const aiConfig = require("./config/aiConfig");
const ai = aiConfig.status();
console.log(
    ai.error
        ? `AI assistant: ${ai.error}`
        : `AI assistant: ${ai.provider} | model ${ai.model} | key set: ${ai.keySet} | package installed: ${ai.sdkInstalled}`
);

const http = require("http");
const express = require("express");
const app = express();
const server = http.createServer(app);
const { initSocket } = require("./services/socket");

const authRoutes = require("./routes/authRoutes");
const employeeRoutes = require("./routes/EmployeeRoutes");
const helmetconfig = require("./config/helmetConfig");
const corsconfig = require("./config/corsConfig");
const mongoDB = require("./config/dbConfig");
const tasksassigned = require("./routes/tasks");
const fileRoutes = require("./routes/fileRoutes");
const aiRoutes = require("./routes/aiRoutes");
const teamRoutes = require("./routes/teamRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const projectRoutes = require("./routes/projectRoutes");
const messageRoutes = require("./routes/messageRoutes");
const projectSuggestionRoutes = require("./routes/projectSuggestionRoutes");
const meetingRoutes = require("./routes/meetingRoutes");
const requestLogger = require("./middleware/requestLogger");

const port = process.env.PORT || 3000;

// Middleware
app.use(corsconfig);
app.use(helmetconfig);
app.use(requestLogger); // record every request, including public login/register endpoints
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);          // public: register + login
app.use("/api/employees", employeeRoutes); // admin only
app.use("/api/tasks", tasksassigned);      // logged-in users (role rules inside)
app.use("/api/files", fileRoutes);         // logged-in users
app.use("/api/ai", aiRoutes);              // logged-in users (AI assistant)
app.use("/api/teams", teamRoutes);         // teams (admin + /mine for employees)
app.use("/api/notifications", notificationRoutes); // employee notifications
app.use("/api/projects", projectRoutes);   // projects (admin + employee team projects)
app.use("/api/project-suggestions", projectSuggestionRoutes); // employee suggestions, admin review
app.use("/api/messages", messageRoutes);   // team message box (team members + leader)
app.use("/api/meetings", meetingRoutes);   // team and project meetings

// Start server after MongoDB connects
const startServer = async () => {
    await mongoDB();
    initSocket(server);

    server.listen(port, () => {
        console.log(`Server is running on http://localhost:${port}`);
    });
};

startServer();
