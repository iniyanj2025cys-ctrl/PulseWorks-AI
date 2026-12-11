const { Readable } = require("stream");
const mongoose = require("mongoose");
const Task = require("../model/tasks");
const Team = require("../model/team");
const Employee = require("../model/employees");
const Project = require("../model/project");
const { getEmployeeFor } = require("../utils/taskAccess");
const cloudinary = require("../config/cloudinaryConfig");
const { notify } = require("../services/notify");
const { removeReportVectors } = require("../services/reportRagService");

/* ---------- helpers ---------- */
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const uploadToCloudinary = (buffer, options) =>
    new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(options, (error, result) =>
            error ? reject(error) : resolve(result)
        );
        Readable.from(buffer).pipe(stream);
    });

// best-effort delete of a report file on Cloudinary (never throws)
const removeReportFile = async (report) => {
    if (!report) return;
    if (report.publicId) {
        try {
            await cloudinary.uploader.destroy(report.publicId, {
                resource_type: report.resourceType || "image",
            });
        } catch (e) {
            console.error("Could not delete old report from Cloudinary:", e.message);
        }
    }
    if (report.ragNamespace) {
        try {
            await removeReportVectors(report);
        } catch (e) {
            console.error("Could not delete old report vectors from Pinecone:", e.message);
        }
    }
};

//Get all tasks  (optional filters:  GET /api/tasks?employee=John&team=<id>)
const getTasks = async (req, res) => {
    const filter = {};
    let employee = null;
    if (req.user.role === "employee") {
        employee = await getEmployeeFor(req.user);
        if (!employee) return res.json([]);
        const ledTeams = await Team.find({ leader: employee._id }).distinct("_id");
        const ownName = new RegExp(`^${escapeRegex(req.user.name.trim())}$`, "i");
        filter.$or = [
            { assignedEmployeeId: employee._id },
            { assignedEmployee: ownName },
            ...(ledTeams.length ? [{ team: { $in: ledTeams } }] : []),
        ];
    } else {
        const who = (req.query.employee || "").trim();
        if (who) filter.assignedEmployee = new RegExp(`^${escapeRegex(who)}$`, "i");
    }
    if (req.user.role === "admin" && req.query.team) {
        if (req.query.team === "none") filter.team = null;
        else if (mongoose.isValidObjectId(req.query.team)) filter.team = req.query.team;
    }
    if (req.user.role === "admin" && req.query.project) {
        if (req.query.project === "none") filter.project = null;
        else if (mongoose.isValidObjectId(req.query.project)) filter.project = req.query.project;
    }
    Task.find(filter)
        .populate({ path: "team", select: "name leader", populate: { path: "leader", select: "name" } })
        .populate("project", "name")
        .sort({ createdAt: -1 })
        .then((tasks) => {
            if (req.user.role !== "employee") return res.json(tasks);
            const rows = tasks.map((task) => {
                const data = task.toObject();
                const isLeader = data.team && String(data.team.leader?._id || data.team.leader || "") === String(employee._id);
                const isAssignee = String(data.assignedEmployeeId || "") === String(employee._id)
                    || data.assignedEmployee.trim().toLowerCase() === req.user.name.trim().toLowerCase();
                data.canSubmitReport = data.team ? Boolean(isLeader) : Boolean(isAssignee);
                data.canUpdateStatus = Boolean(isAssignee);
                return data;
            });
            res.json(rows);
        })
        .catch((error) => {
            console.error("Error fetching tasks:", error);
            res.status(500).json({ error: "Internal server error" });
        });
};

//Get task by ID
const getTaskById = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id)
            .populate({ path: "team", select: "name leader", populate: { path: "leader", select: "name" } })
            .populate("project", "name");
        if (!task) return res.status(404).json({ error: "Task not found" });
        if (req.user.role === "employee") {
            const employee = await getEmployeeFor(req.user);
            const ownTask = employee && (String(task.assignedEmployeeId || "") === String(employee._id)
                || task.assignedEmployee.trim().toLowerCase() === req.user.name.trim().toLowerCase());
            const isTeamLeader = employee && task.team && String(task.team.leader?._id || task.team.leader || "") === String(employee._id);
            if (!ownTask && !isTeamLeader) return res.status(403).json({ error: "This task is not assigned to you or your team" });
            const data = task.toObject();
            data.canSubmitReport = task.team ? Boolean(isTeamLeader) : Boolean(ownTask);
            data.canUpdateStatus = Boolean(ownTask);
            return res.json(data);
        }
        res.json(task);
    } catch (error) {
        console.error("Error fetching task:", error);
        if (error.name === "CastError") return res.status(400).json({ error: "Invalid task id" });
        res.status(500).json({ error: "Internal server error" });
    }
};

//Create a new task (for one employee or a team)
const createTask = async (req, res) => {
    try {
        const { title, description, assignedEmployee, assignedEmployeeId, teamId, projectId, memberIds, priority, dueDate, status } = req.body;

        let project = null;
        if (projectId) {
            if (!mongoose.isValidObjectId(projectId)) return res.status(400).json({ error: "Invalid project id" });
            project = await Project.findById(projectId);
            if (!project) return res.status(404).json({ error: "Project not found" });
        }

        // Team assignment: each selected member gets their own task copy + notification
        if (teamId) {
            if (!mongoose.isValidObjectId(teamId)) {
                return res.status(400).json({ error: "Invalid team id" });
            }
            const team = await Team.findById(teamId).populate("members", "name email");
            if (!team) {
                return res.status(404).json({ error: "Team not found" });
            }
            if (!team.members || team.members.length === 0) {
                return res.status(400).json({ error: "This team has no members yet" });
            }

            let targets = team.members;
            if (memberIds !== undefined) {
                if (!Array.isArray(memberIds) || memberIds.length === 0) {
                    return res.status(400).json({ error: "Select at least one team member" });
                }
                const wanted = new Set(memberIds.map(String));
                targets = team.members.filter((m) => wanted.has(String(m._id)));
                if (targets.length === 0) {
                    return res.status(400).json({ error: "Selected members do not belong to this team" });
                }
            }

            const docs = targets.map((m) => ({
                title,
                description,
                assignedEmployee: m.name,
                assignedEmployeeId: m._id,
                team: team._id,
                project: project ? project._id : null,
                priority,
                dueDate,
                status,
            }));
            const createdTasks = await Task.insertMany(docs);

            await notify(
                createdTasks.map((t, idx) => ({
                    recipient: targets[idx]._id,
                    type: "task_assigned",
                    title: `New team task (${team.name})`,
                    message: t.title,
                    task: t._id,
                    team: team._id,
                }))
            );

            return res.status(201).json({
                created: createdTasks.length,
                team: { _id: team._id, name: team.name },
                tasks: createdTasks,
            });
        }

        // Single employee assignment
        let empName = assignedEmployee;
        let empId = null;
        if (assignedEmployeeId) {
            if (!mongoose.isValidObjectId(assignedEmployeeId)) {
                return res.status(400).json({ error: "Invalid employee id" });
            }
            const emp = await Employee.findById(assignedEmployeeId);
            if (!emp) {
                return res.status(404).json({ error: "Employee not found" });
            }
            empName = emp.name;
            empId = emp._id;
        } else if (assignedEmployee) {
            const emp = await Employee.findOne({ name: new RegExp(`^${escapeRegex(String(assignedEmployee).trim())}$`, "i") });
            if (emp) {
                empName = emp.name;
                empId = emp._id;
            }
        }

        const task = await Task.create({
            title,
            description,
            assignedEmployee: empName,
            assignedEmployeeId: empId,
            project: project ? project._id : null,
            priority,
            dueDate,
            status,
        });

        if (empId) {
            await notify({
                recipient: empId,
                type: "task_assigned",
                title: "New task assigned",
                message: task.title,
                task: task._id,
                team: null,
            });
        }

        res.status(201).json(task);
    } catch (error) {
        console.error("Error creating task:", error);
        if (error.name === "ValidationError") {
            return res.status(400).json({ error: error.message });
        }
        res.status(500).json({ error: "Internal server error" });
    }
};

//Update a task  (the report field is NOT touched here)
const updateTask = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, assignedEmployee, assignedEmployeeId, priority, dueDate, status, projectId } = req.body;

        const task = await Task.findById(id);
        if (!task) {
            return res.status(404).json({ error: "Task not found" });
        }

        const prevAssignee = task.assignedEmployee;

        if (title !== undefined) task.title = title;
        if (description !== undefined) task.description = description;
        if (priority !== undefined) task.priority = priority;
        if (dueDate !== undefined) task.dueDate = dueDate;
        if (status !== undefined) task.status = status;
        if (projectId !== undefined) {
            if (projectId === null || projectId === "") task.project = null;
            else {
                if (!mongoose.isValidObjectId(projectId)) return res.status(400).json({ error: "Invalid project id" });
                const project = await Project.findById(projectId);
                if (!project) return res.status(404).json({ error: "Project not found" });
                task.project = project._id;
            }
        }

        if (assignedEmployeeId) {
            if (!mongoose.isValidObjectId(assignedEmployeeId)) {
                return res.status(400).json({ error: "Invalid employee id" });
            }
            const emp = await Employee.findById(assignedEmployeeId);
            if (!emp) {
                return res.status(404).json({ error: "Employee not found" });
            }
            task.assignedEmployee = emp.name;
            task.assignedEmployeeId = emp._id;
        } else if (assignedEmployee !== undefined) {
            task.assignedEmployee = assignedEmployee;
            const emp = await Employee.findOne({ name: new RegExp(`^${escapeRegex(String(assignedEmployee).trim())}$`, "i") });
            task.assignedEmployeeId = emp ? emp._id : null;
        }

        await task.save();
        await task.populate("team", "name");
        await task.populate("project", "name");

        if (task.assignedEmployee !== prevAssignee && task.assignedEmployeeId) {
            await notify({
                recipient: task.assignedEmployeeId,
                type: "task_assigned",
                title: task.team ? `New team task (${task.team.name})` : "New task assigned",
                message: task.title,
                task: task._id,
                team: task.team ? task.team._id : null,
            });
        }

        res.json(task);
    } catch (error) {
        console.error("Error updating task:", error);
        if (error.name === "ValidationError") {
            return res.status(400).json({ error: error.message });
        }
        if (error.name === "CastError") {
            return res.status(400).json({ error: "Invalid task id" });
        }
        res.status(500).json({ error: "Internal server error" });
    }
};

//Employee changes the status of THEIR OWN task:  PATCH /api/tasks/:id/status   { status }
const STATUSES = ["Pending", "Accepted", "In Progress", "Completed"];
const updateTaskStatus = async (req, res) => {
    try {
        const { status } = req.body;
        if (!STATUSES.includes(status)) {
            return res.status(400).json({ error: `Status must be one of: ${STATUSES.join(", ")}` });
        }

        const task = await Task.findById(req.params.id);
        if (!task) {
            return res.status(404).json({ error: "Task not found" });
        }
        const employee = await getEmployeeFor(req.user);
        if (!employee || (String(task.assignedEmployeeId || "") !== String(employee._id)
            && task.assignedEmployee.trim().toLowerCase() !== req.user.name.trim().toLowerCase())) {
            return res.status(403).json({ error: "This task is not assigned to you" });
        }

        task.status = status;
        await task.save();
        await task.populate("team", "name");
        await task.populate("project", "name");
        res.json(task);
    } catch (error) {
        console.error("Error updating status:", error);
        if (error.name === "CastError") {
            return res.status(400).json({ error: "Invalid task id" });
        }
        res.status(500).json({ error: "Internal server error" });
    }
};

//Delete a task (also removes its report file from Cloudinary)
const deleteTask = (req, res) => {
    const { id } = req.params;
    Task.findByIdAndDelete(id)
        .then(async (task) => {
            if (!task) {
                return res.status(404).json({ error: "Task not found" });
            }
            await removeReportFile(task.report);
            res.json(task);
        })
        .catch((error) => {
            console.error("Error deleting task:", error);
            res.status(500).json({ error: "Internal server error" });
        });
};

//Employee submits (or replaces) the final report:  POST /api/tasks/:id/report
//multipart/form-data  ->  report (file), note (text, optional). The employee is taken from the login token.
const submitReport = async (req, res) => {
    try {
        const { id } = req.params;
        const employee = await getEmployeeFor(req.user);
        const note = (req.body.note || "").trim().slice(0, 500);

        if (!req.file) {
            return res.status(400).json({ error: "Please choose a report file" });
        }
        if (!employee) {
            return res.status(403).json({ error: "Employee profile not found" });
        }

        const task = await Task.findById(id);
        if (!task) {
            return res.status(404).json({ error: "Task not found" });
        }
        let submitter = employee.name;
        if (task.team) {
            const team = await Team.findById(task.team).select("name leader");
            if (!team || String(team.leader || "") !== String(employee._id)) {
                return res.status(403).json({ error: "Only this team's leader can submit its final report" });
            }
        } else if (String(task.assignedEmployeeId || "") !== String(employee._id)
            && task.assignedEmployee.trim().toLowerCase() !== employee.name.trim().toLowerCase()) {
            return res.status(403).json({ error: "Only the assigned employee can submit this final report" });
        }

        const result = await uploadToCloudinary(req.file.buffer, {
            resource_type: "auto",
            folder: "pulseworks-reports",
            use_filename: true,
            unique_filename: true,
        });

        const oldReport = task.report;

        task.report = {
            url: result.secure_url,
            publicId: result.public_id,
            resourceType: result.resource_type,
            originalName: req.file.originalname,
            mimetype: req.file.mimetype,
            size: req.file.size,
            note,
            submittedBy: submitter,
            submittedById: employee._id,
            submittedAt: new Date(),
        };
        task.status = "Completed"; // submitting the final report completes the task
        await task.save();
        await task.populate("team", "name leader");
        await task.populate("project", "name");

        if (oldReport) await removeReportFile(oldReport); // replaced an earlier report

        const response = task.toObject();
        response.canSubmitReport = true;
        res.status(201).json(response);
    } catch (error) {
        console.error("Error submitting report:", error);
        res.status(500).json({ error: error.message || "Failed to submit report" });
    }
};

module.exports = {
    getTasks,
    getTaskById,
    createTask,
    updateTask,
    updateTaskStatus,
    deleteTask,
    submitReport,
};
