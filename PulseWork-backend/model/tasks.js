const mongoose = require("mongoose");

// Final report submitted by the employee (stored inside the task document)
const reportSchema = new mongoose.Schema(
    {
        url: { type: String, required: true },          // Cloudinary secure URL
        publicId: { type: String, required: true },     // needed to delete/replace the file later
        resourceType: { type: String, default: "image" }, // Cloudinary: image | raw | video
        originalName: { type: String, required: true },
        mimetype: { type: String },
        size: { type: Number },
        note: { type: String, maxlength: 500, default: "" },
        submittedBy: { type: String },
        submittedById: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", default: null },
        submittedAt: { type: Date, default: Date.now },
        summary: { type: String, maxlength: 4000, default: "" },
        summarizedAt: { type: Date, default: null },
        summarizedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        ragVersion: { type: String, default: null },
        ragNamespace: { type: String, default: null },
        ragIndexedAt: { type: Date, default: null },
    },
    { _id: false }
);

const taskSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
        },
        description: {
            type: String,
            required: true,
            maxlength: 300,
        },
        assignedEmployee: {
            type: String,
            required: true,
        },
        assignedEmployeeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            default: null,
        },
        team: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Team",
            default: null,
        },
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            default: null,
        },
        priority: {
            type: String,
            enum: ["Low", "Medium", "High"],
            default: "Medium",
        },
        dueDate: {
            type: Date,
            required: true,
        },
        status: {
            type: String,
            enum: ["Pending", "Accepted", "In Progress", "Completed"],
            default: "Pending",
        },
        report: {
            type: reportSchema,
            default: null,
        },
    },
    { timestamps: true }
);

const Task = mongoose.model("Task", taskSchema);

module.exports = Task;
