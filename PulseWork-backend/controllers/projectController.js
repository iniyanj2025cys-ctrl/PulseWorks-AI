const mongoose = require("mongoose");
const Project = require("../model/project");
const Task = require("../model/tasks");
const { getEmployeeFor } = require("../utils/taskAccess");

const handleError = (res, error, action) => {
    console.error(`Error ${action}:`, error);
    if (error.code === 11000) return res.status(409).json({ error: "A project with this name already exists" });
    if (error.name === "ValidationError") return res.status(400).json({ error: error.message });
    if (error.name === "CastError") return res.status(400).json({ error: "Invalid project id" });
    res.status(500).json({ error: "Internal server error" });
};

const cleanStack = (input) => {
    if (Array.isArray(input)) return [...new Set(input.map((s) => String(s).trim()).filter(Boolean))];
    if (typeof input === "string") return [...new Set(input.split(",").map((s) => s.trim()).filter(Boolean))];
    return [];
};

// GET /api/projects (admin: all, employee: projects of teams they belong to)
const listProjects = async (req, res) => {
    try {
        if (req.user.role === "admin") {
            const projects = await Project.find().sort({ createdAt: -1 });
            return res.json(projects);
        }
        const me = await getEmployeeFor(req.user);
        if (!me) return res.json([]);
        const assignedTasks = await Task.find({ assignedEmployeeId: me._id, project: { $ne: null } }).distinct("project");
        const projects = await Project.find({ _id: { $in: assignedTasks } }).sort({ createdAt: -1 });
        res.json(projects);
    } catch (error) {
        handleError(res, error, "listing projects");
    }
};

// POST /api/projects (admin)
const createProject = async (req, res) => {
    try {
        const { name, domain, description, clientOrStakeholder, priority, status, startDate, dueDate, techStack, objectives } = req.body;
        const project = await Project.create({
            name,
            domain,
            description,
            clientOrStakeholder,
            priority,
            status,
            startDate: startDate || null,
            dueDate: dueDate || null,
            techStack: cleanStack(techStack),
            objectives,
        });
        res.status(201).json(project);
    } catch (error) {
        handleError(res, error, "creating project");
    }
};

// PUT /api/projects/:id (admin)
const updateProject = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid project id" });
        const existingProject = await Project.findById(req.params.id);
        if (!existingProject) return res.status(404).json({ error: "Project not found" });
        const { name, domain, description, clientOrStakeholder, priority, status, startDate, dueDate, techStack, objectives } = req.body;
        const update = {
            ...(name !== undefined && { name }),
            ...(domain !== undefined && { domain }),
            ...(description !== undefined && { description }),
            ...(clientOrStakeholder !== undefined && { clientOrStakeholder }),
            ...(priority !== undefined && { priority }),
            ...(status !== undefined && { status }),
            ...(startDate !== undefined && { startDate: startDate || null }),
            ...(dueDate !== undefined && { dueDate: dueDate || null }),
            ...(techStack !== undefined && { techStack: cleanStack(techStack) }),
            ...(objectives !== undefined && { objectives }),
        };
        const project = await Project.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
        if (!project) return res.status(404).json({ error: "Project not found" });
        res.json(project);
    } catch (error) {
        handleError(res, error, "updating project");
    }
};

// DELETE /api/projects/:id (admin)
const deleteProject = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid project id" });
        const project = await Project.findByIdAndDelete(req.params.id);
        if (!project) return res.status(404).json({ error: "Project not found" });
        await Task.updateMany({ project: project._id }, { $set: { project: null } });
        res.json({ ok: true, _id: project._id });
    } catch (error) {
        handleError(res, error, "deleting project");
    }
};

module.exports = { listProjects, createProject, updateProject, deleteProject };
