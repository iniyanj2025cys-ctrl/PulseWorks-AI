const mongoose = require("mongoose");
const Team = require("../model/team");
const TeamMessage = require("../model/teamMessage");
const { getEmployeeFor } = require("../utils/taskAccess");
const { emitToTeam } = require("../services/socket");

// Verify the logged-in user can access this team's message box
const ensureTeamAccess = async (req, teamId) => {
    if (!mongoose.isValidObjectId(teamId)) return { error: { status: 400, msg: "Invalid team id" } };
    const team = await Team.findById(teamId);
    if (!team) return { error: { status: 404, msg: "Team not found" } };

    if (req.user.role === "admin") {
        return { team, me: null, roleLabel: "Admin" };
    }

    const me = await getEmployeeFor(req.user);
    if (!me) return { error: { status: 403, msg: "Employee profile not found" } };

    const isMember = team.members.some((m) => String(m) === String(me._id)) || (team.leader && String(team.leader) === String(me._id));
    if (!isMember) return { error: { status: 403, msg: "You are not a member of this team" } };

    let roleLabel = "Member";
    if (team.leader && String(team.leader) === String(me._id)) {
        roleLabel = "Team Leader";
    } else {
        const mr = (team.memberRoles || []).find((r) => String(r.employee) === String(me._id));
        if (mr && mr.role) roleLabel = mr.role;
    }

    return { team, me, roleLabel };
};

// GET /api/messages/:teamId
const listMessages = async (req, res) => {
    try {
        const access = await ensureTeamAccess(req, req.params.teamId);
        if (access.error) return res.status(access.error.status).json({ error: access.error.msg });

        const messages = await TeamMessage.find({ team: access.team._id }).sort({ createdAt: 1 }).limit(100).lean();
        res.json(messages);
    } catch (error) {
        console.error("Error listing team messages:", error);
        res.status(500).json({ error: "Internal server error" });
    }
};

// POST /api/messages/:teamId  { text }
const sendMessage = async (req, res) => {
    try {
        const access = await ensureTeamAccess(req, req.params.teamId);
        if (access.error) return res.status(access.error.status).json({ error: access.error.msg });

        const text = String(req.body.text || "").trim();
        if (!text) return res.status(400).json({ error: "Message text is required" });

        const msg = await TeamMessage.create({
            team: access.team._id,
            sender: access.me ? access.me._id : req.user._id,
            senderName: access.me ? access.me.name : req.user.name,
            senderRole: access.roleLabel,
            text: text.slice(0, 1000),
        });

        emitToTeam(access.team._id, "team_message", msg);
        res.status(201).json(msg);
    } catch (error) {
        console.error("Error sending team message:", error);
        res.status(500).json({ error: "Internal server error" });
    }
};

module.exports = { listMessages, sendMessage };
