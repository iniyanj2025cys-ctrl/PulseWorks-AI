const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
        domain: { type: String, required: true, trim: true, maxlength: 60 },
        description: { type: String, trim: true, maxlength: 500, default: "" },
        clientOrStakeholder: { type: String, trim: true, maxlength: 80, default: "" },
        priority: { type: String, enum: ["Low", "Medium", "High", "Critical"], default: "Medium" },
        status: { type: String, enum: ["Planning", "Active", "On Hold", "Completed"], default: "Planning" },
        startDate: { type: Date, default: null },
        dueDate: { type: Date, default: null },
        techStack: [{ type: String, trim: true }],
        objectives: { type: String, trim: true, maxlength: 500, default: "" },
    },
    { timestamps: true }
);

projectSchema.index({ name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

module.exports = mongoose.model("Project", projectSchema);
