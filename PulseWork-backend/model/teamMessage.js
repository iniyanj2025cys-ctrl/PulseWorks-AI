const mongoose = require("mongoose");

const teamMessageSchema = new mongoose.Schema(
    {
        team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true, index: true },
        sender: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
        senderName: { type: String, required: true },
        senderRole: { type: String, default: "Member" },
        text: { type: String, required: true, trim: true, maxlength: 1000 },
    },
    { timestamps: true }
);

teamMessageSchema.index({ team: 1, createdAt: 1 });

module.exports = mongoose.model("TeamMessage", teamMessageSchema);
