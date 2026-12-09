const mongoose = require("mongoose");

// One notification for one employee. Kept in MongoDB so people who were
// offline still see it later (Socket.IO can push the same record live).
const notificationSchema = new mongoose.Schema(
    {
        recipient: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
        type: { type: String, enum: ["team_added", "team_removed", "team_leader", "team_role_updated", "task_assigned", "project_suggestion_approved", "project_suggestion_rejected", "meeting_scheduled"], required: true },
        title: { type: String, required: true, maxlength: 120 },
        message: { type: String, default: "", maxlength: 300 },
        task: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
        team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null },
        meeting: { type: mongoose.Schema.Types.ObjectId, ref: "Meeting", default: null },
        read: { type: Boolean, default: false },
    },
    { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
