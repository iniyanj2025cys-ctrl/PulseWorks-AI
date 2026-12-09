const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true, maxlength: 100 },
    agenda: { type: String, trim: true, maxlength: 1000, default: "" },
    startsAt: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, required: true, min: 15, max: 240, default: 30 },
    targetType: { type: String, enum: ["team", "project"], required: true },
    team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
    attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: "Employee" }],
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    organizerEmployee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", default: null },
    meetUrl: { type: String, trim: true, maxlength: 500, default: "" },
    calendarUrl: { type: String, maxlength: 2000, default: "" },
}, { timestamps: true });

meetingSchema.index({ attendees: 1, startsAt: 1 });

module.exports = mongoose.model("Meeting", meetingSchema);
