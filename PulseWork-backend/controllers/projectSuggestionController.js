const mongoose = require("mongoose");
const ProjectSuggestion = require("../model/projectSuggestion");
const Project = require("../model/project");
const { getEmployeeFor } = require("../utils/taskAccess");
const { notify } = require("../services/notify");

const cleanStack = (value) => {
    const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
    return [...new Set(items.map((item) => String(item).trim()).filter(Boolean))];
};

const handleError = (res, error) => {
    if (error.name === "ValidationError") return res.status(400).json({ error: error.message });
    if (error.name === "CastError") return res.status(400).json({ error: "Invalid suggestion id" });
    console.error("Project suggestion error:", error);
    res.status(500).json({ error: "Internal server error" });
};

const listSuggestions = async (req, res) => {
    try {
        let filter = {};
        if (req.user.role === "employee") {
            const employee = await getEmployeeFor(req.user);
            if (!employee) return res.json([]);
            filter.suggestedBy = employee._id;
        }
        const suggestions = await ProjectSuggestion.find(filter)
            .populate("suggestedBy", "name email")
            .populate("project", "name status")
            .sort({ createdAt: -1 });
        res.json(suggestions);
    } catch (error) {
        handleError(res, error);
    }
};

const createSuggestion = async (req, res) => {
    try {
        const employee = await getEmployeeFor(req.user);
        if (!employee) return res.status(403).json({ error: "Employee profile not found" });
        const suggestion = await ProjectSuggestion.create({
            name: req.body.name,
            domain: req.body.domain,
            description: req.body.description,
            clientOrStakeholder: req.body.clientOrStakeholder,
            priority: req.body.priority,
            startDate: req.body.startDate || null,
            dueDate: req.body.dueDate || null,
            techStack: cleanStack(req.body.techStack),
            objectives: req.body.objectives,
            suggestedBy: employee._id,
        });
        await suggestion.populate("suggestedBy", "name email");
        res.status(201).json(suggestion);
    } catch (error) {
        handleError(res, error);
    }
};

const reviewSuggestion = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid suggestion id" });
        const { status, reviewNote = "" } = req.body;
        if (!["Approved", "Rejected"].includes(status)) return res.status(400).json({ error: "Status must be Approved or Rejected" });
        if (String(reviewNote).length > 500) return res.status(400).json({ error: "Review note must be 500 characters or fewer" });

        const suggestion = await ProjectSuggestion.findById(req.params.id);
        if (!suggestion) return res.status(404).json({ error: "Suggestion not found" });
        if (suggestion.status !== "Pending") return res.status(409).json({ error: "This suggestion has already been reviewed" });

        let project = null;
        if (status === "Approved") {
            project = await Project.create({
                name: suggestion.name,
                domain: suggestion.domain,
                description: suggestion.description,
                clientOrStakeholder: suggestion.clientOrStakeholder,
                priority: suggestion.priority,
                status: "Planning",
                startDate: suggestion.startDate,
                dueDate: suggestion.dueDate,
                techStack: suggestion.techStack,
                objectives: suggestion.objectives,
            });
            suggestion.project = project._id;
        }

        suggestion.status = status;
        suggestion.reviewNote = String(reviewNote).trim();
        suggestion.reviewedBy = req.user._id;
        suggestion.reviewedAt = new Date();
        await suggestion.save();
        await notify({
            recipient: suggestion.suggestedBy,
            type: status === "Approved" ? "project_suggestion_approved" : "project_suggestion_rejected",
            title: status === "Approved" ? "Your project suggestion was approved" : "Your project suggestion was reviewed",
            message: status === "Approved"
                ? `“${suggestion.name}” was approved and added to projects.${suggestion.reviewNote ? ` ${suggestion.reviewNote}` : ""}`
                : `“${suggestion.name}” was not approved.${suggestion.reviewNote ? ` ${suggestion.reviewNote}` : ""}`,
        });
        await suggestion.populate("suggestedBy", "name email");
        await suggestion.populate("project", "name status");
        res.json({ suggestion, project });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ error: "A project with this name already exists" });
        handleError(res, error);
    }
};

module.exports = { listSuggestions, createSuggestion, reviewSuggestion };
