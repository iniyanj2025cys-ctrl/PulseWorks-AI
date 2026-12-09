const mongoose = require("mongoose");

const memberRoleSchema = new mongoose.Schema(
    {
        employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
        role: { type: String, trim: true, maxlength: 60, default: "Team Member" },
    },
    { _id: false }
);

const teamSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
        description: { type: String, trim: true, maxlength: 200, default: "" },
        department: { type: String, trim: true, maxlength: 60, default: "" },
        leader: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", default: null },
        requiredRoles: [{ type: String, trim: true, maxlength: 60 }],
        memberRoles: [memberRoleSchema],
        sprintGoal: { type: String, trim: true, maxlength: 200, default: "" },
        members: [{ type: mongoose.Schema.Types.ObjectId, ref: "Employee" }],
    },
    { timestamps: true }
);

// team names are unique, ignoring upper/lower case
teamSchema.index({ name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

module.exports = mongoose.model("Team", teamSchema);
