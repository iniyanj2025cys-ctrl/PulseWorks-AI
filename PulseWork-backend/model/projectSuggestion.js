const mongoose = require("mongoose");

const projectSuggestionSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
        domain: { type: String, required: true, trim: true, maxlength: 60 },
        description: { type: String, trim: true, maxlength: 500, default: "" },
        clientOrStakeholder: { type: String, trim: true, maxlength: 80, default: "" },
        priority: { type: String, enum: ["Low", "Medium", "High", "Critical"], default: "Medium" },
        startDate: { type: Date, default: null },
        dueDate: { type: Date, default: null },
        techStack: [{ type: String, trim: true }],
        objectives: { type: String, trim: true, maxlength: 500, default: "" },
        suggestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
        status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending", index: true },
        reviewNote: { type: String, trim: true, maxlength: 500, default: "" },
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        reviewedAt: { type: Date, default: null },
        project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
    },
    { timestamps: true }
);

projectSuggestionSchema.index({ suggestedBy: 1, createdAt: -1 });

module.exports = mongoose.model("ProjectSuggestion", projectSuggestionSchema);
