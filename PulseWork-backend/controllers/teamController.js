const mongoose = require("mongoose");
const Team = require("../model/team");
const Task = require("../model/tasks");
const Employee = require("../model/employees");
const { getEmployeeFor } = require("../utils/taskAccess");
const { notify } = require("../services/notify");

const fail = (status, message) => Object.assign(new Error(message), { status });

const handleError = (res, error, action) => {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error(`Error ${action}:`, error);
    if (error.code === 11000) return res.status(409).json({ error: "A team with this name already exists" });
    if (error.name === "ValidationError") return res.status(400).json({ error: error.message });
    if (error.name === "CastError") return res.status(400).json({ error: "Invalid id" });
    res.status(500).json({ error: "Internal server error" });
};

// validate a list of employee ids
const cleanMemberIds = async (input) => {
    if (!Array.isArray(input)) throw fail(400, "members must be a list of employee ids");
    const ids = [...new Set(input.map(String))];
    if (ids.some((id) => !mongoose.isValidObjectId(id))) throw fail(400, "Invalid employee id in members");
    if (ids.length) {
        const found = await Employee.countDocuments({ _id: { $in: ids } });
        if (found !== ids.length) throw fail(400, "One or more employees do not exist");
    }
    return ids;
};

const cleanLeaderId = async (input, memberIds) => {
    if (!input || !mongoose.isValidObjectId(String(input))) throw fail(400, "Choose a valid team leader");
    const leaderId = String(input);
    if (!memberIds.includes(leaderId)) memberIds.push(leaderId);
    return leaderId;
};

const cleanMemberRoles = (input, memberIds, leaderId) => {
    if (!Array.isArray(input)) throw fail(400, "memberRoles must be a list");
    const seen = new Set();
    const roles = input.map((item) => {
        const employee = String(item?.employee || item?.employeeId || "");
        const role = String(item?.role || "").trim();
        if (!mongoose.isValidObjectId(employee) || !memberIds.includes(employee)) throw fail(400, "Each role must belong to a selected team member");
        if (!role || role.length > 60) throw fail(400, "Each team member needs a role between 1 and 60 characters");
        if (seen.has(employee)) throw fail(400, "Duplicate member role entry");
        seen.add(employee);
        return { employee, role };
    });
    const assigned = new Set(roles.map((item) => item.employee));
    if (memberIds.some((id) => id !== String(leaderId || "") && !assigned.has(id))) {
        throw fail(400, "Assign a role to every selected team member");
    }
    return roles;
};

// task counts per team: { teamId: { total, pending, inProgress, completed } }
const statsFor = async (teamIds) => {
    const map = {};
    teamIds.forEach((id) => { map[String(id)] = { total: 0, pending: 0, accepted: 0, inProgress: 0, completed: 0 }; });
    if (teamIds.length === 0) return map;

    const rows = await Task.aggregate([
        { $match: { team: { $in: teamIds } } },
        { $group: { _id: { team: "$team", status: "$status" }, n: { $sum: 1 } } },
    ]);
    rows.forEach((r) => {
        const s = map[String(r._id.team)];
        if (!s) return;
        s.total += r.n;
        if (r._id.status === "Pending") s.pending += r.n;
        else if (r._id.status === "Accepted") s.accepted += r.n;
        else if (r._id.status === "In Progress") s.inProgress += r.n;
        else if (r._id.status === "Completed") s.completed += r.n;
    });
    return map;
};

const roleFor = (team, employeeId) => {
    if (team.leader && String(team.leader._id || team.leader) === String(employeeId)) return "Team Leader";
    const memberRole = (team.memberRoles || []).find((entry) => String(entry.employee?._id || entry.employee) === String(employeeId));
    return memberRole?.role || "Team Member";
};

const shape = (team, stats, myRole) => ({
    _id: team._id,
    name: team.name,
    description: team.description,
    members: team.members,
    leader: team.leader,
    memberRoles: team.memberRoles || [],
    department: team.department || "",
    createdAt: team.createdAt,
    stats,
    ...(myRole ? { myRole } : {}),
});

// GET /api/teams  (admin)  -> every team with members and progress
const listTeams = async (req, res) => {
    try {
        const teams = await Team.find().sort({ name: 1 }).populate("members", "name email").populate("leader", "name email").populate("memberRoles.employee", "name email");
        const stats = await statsFor(teams.map((t) => t._id));
        res.json(teams.map((t) => shape(t, stats[String(t._id)])));
    } catch (error) {
        handleError(res, error, "listing teams");
    }
};

// GET /api/teams/mine  (employee)  -> the teams I belong to (teammate names only)
const myTeams = async (req, res) => {
    try {
        const me = await getEmployeeFor(req.user);
        if (!me) return res.json([]);
        const teams = await Team.find({ $or: [{ members: me._id }, { leader: me._id }] }).sort({ name: 1 }).populate("members", "name").populate("leader", "name").populate("memberRoles.employee", "name");
        const stats = await statsFor(teams.map((t) => t._id));
        res.json(teams.map((t) => shape(t, stats[String(t._id)], roleFor(t, me._id))));
    } catch (error) {
        handleError(res, error, "loading my teams");
    }
};

// POST /api/teams (admin) { name, description, memberIds, leaderId, memberRoles: [{ employee, role }] }
const createTeam = async (req, res) => {
    try {
        const { name, description, leaderId } = req.body;
        const ids = await cleanMemberIds(req.body.memberIds ?? []);
        const leadId = await cleanLeaderId(leaderId, ids);
        const memberRoles = cleanMemberRoles(req.body.memberRoles ?? [], ids, leadId);
        const team = await Team.create({ name, description, members: ids, leader: leadId, memberRoles });

        await notify([
            ...ids.filter((id) => id !== leadId).map((id) => ({
                recipient: id,
                type: "team_added",
                title: "You were added to a team",
                message: `You are now a member of ${team.name}. Role: ${memberRoles.find((entry) => entry.employee === id)?.role || "Team Member"}.`,
                team: team._id,
            })),
            { recipient: leadId, type: "team_leader", title: "You are the team leader", message: `You are the team leader of ${team.name}.`, team: team._id },
        ]);

        await team.populate("members", "name email");
        await team.populate("leader", "name email");
        await team.populate("memberRoles.employee", "name email");
        const stats = await statsFor([team._id]);
        res.status(201).json(shape(team, stats[String(team._id)]));
    } catch (error) {
        handleError(res, error, "creating team");
    }
};

// PUT /api/teams/:id (admin) { name?, description?, memberIds?, leaderId?, memberRoles? }
const updateTeam = async (req, res) => {
    try {
        const team = await Team.findById(req.params.id);
        if (!team) return res.status(404).json({ error: "Team not found" });

        const { name, description } = req.body;
        const before = team.members.map(String);
        const previousLeaderId = String(team.leader || "");
        let after = before;

        if (name !== undefined) team.name = name;
        if (description !== undefined) team.description = description;
        if (req.body.memberIds !== undefined) after = await cleanMemberIds(req.body.memberIds);
        let leaderId = req.body.leaderId !== undefined ? String(req.body.leaderId) : String(team.leader || "");
        if (req.body.leaderId !== undefined || team.leader) {
            leaderId = await cleanLeaderId(leaderId, after);
        }
        const beforeRoles = new Map((team.memberRoles || []).map((entry) => [String(entry.employee), entry.role]));
        let memberRoles = req.body.memberRoles !== undefined
            ? cleanMemberRoles(req.body.memberRoles, after, leaderId)
            : (team.memberRoles || []).filter((entry) => after.includes(String(entry.employee))).map((entry) => ({ employee: entry.employee, role: entry.role }));
        team.members = after;
        team.leader = leaderId || null;
        team.memberRoles = memberRoles;
        await team.save();

        const added = after.filter((id) => !before.includes(id));
        const removed = before.filter((id) => !after.includes(id));
        const leaderChanged = req.body.leaderId !== undefined && leaderId !== previousLeaderId;
        await notify([
            ...added.filter((id) => id !== leaderId).map((id) => ({
                recipient: id,
                type: "team_added",
                title: "You were added to a team",
                message: `You are now a member of ${team.name}. Role: ${memberRoles.find((entry) => String(entry.employee) === id)?.role || "Team Member"}.`,
                team: team._id,
            })),
            ...removed.map((id) => ({
                recipient: id,
                type: "team_removed",
                title: "You were removed from a team",
                message: `You are no longer a member of ${team.name}`,
                team: team._id,
            })),
            ...memberRoles.filter((entry) => beforeRoles.has(String(entry.employee)) && beforeRoles.get(String(entry.employee)) !== entry.role).map((entry) => ({
                recipient: entry.employee,
                type: "team_role_updated",
                title: "Your team role was updated",
                message: `Your role in ${team.name} is now ${entry.role}.`,
                team: team._id,
            })),
            ...(leaderChanged ? [{ recipient: leaderId, type: "team_leader", title: "You are the team leader", message: `You are the team leader of ${team.name}.`, team: team._id }] : []),
        ]);

        await team.populate("members", "name email");
        await team.populate("leader", "name email");
        await team.populate("memberRoles.employee", "name email");
        const stats = await statsFor([team._id]);
        res.json(shape(team, stats[String(team._id)]));
    } catch (error) {
        handleError(res, error, "updating team");
    }
};

// DELETE /api/teams/:id  (admin)  -> tasks stay, they just lose the team label
const deleteTeam = async (req, res) => {
    try {
        const team = await Team.findByIdAndDelete(req.params.id);
        if (!team) return res.status(404).json({ error: "Team not found" });
        await Task.updateMany({ team: team._id }, { $set: { team: null } });
        res.json({ ok: true, _id: team._id });
    } catch (error) {
        handleError(res, error, "deleting team");
    }
};

module.exports = { listTeams, myTeams, createTeam, updateTeam, deleteTeam };
