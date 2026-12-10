const mongoose = require("mongoose");
const Meeting = require("../model/meeting");
const Team = require("../model/team");
const Project = require("../model/project");
const Task = require("../model/tasks");
const Employee = require("../model/employees");
const { getEmployeeFor } = require("../utils/taskAccess");
const { notify } = require("../services/notify");

const NAME_REGEX = (value) => new RegExp(`^${String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
const calendarDate = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const makeCalendarUrl = ({ title, agenda, startsAt, durationMinutes, attendees }) => {
    const endsAt = new Date(startsAt.getTime() + durationMinutes * 60000);
    const emails = attendees.map((person) => person.email).filter(Boolean).join(",");
    const params = new URLSearchParams({
        action: "TEMPLATE",
        text: title,
        dates: `${calendarDate(startsAt)}/${calendarDate(endsAt)}`,
        details: agenda || "PulseWorksAI team meeting",
        location: "Google Meet",
    });
    if (emails) params.set("add", emails);
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

const meetingPopulate = [
    { path: "team", select: "name" },
    { path: "project", select: "name" },
    { path: "organizer", select: "name email role" },
    { path: "attendees", select: "name email" },
];

const listMeetings = async (req, res) => {
    try {
        let filter = {};
        if (req.user.role === "employee") {
            const employee = await getEmployeeFor(req.user);
            if (!employee) return res.json([]);
            filter = { $or: [{ attendees: employee._id }, { organizerEmployee: employee._id }] };
        }
        let query = Meeting.find(filter).sort({ startsAt: 1 });
        for (const item of meetingPopulate) query = query.populate(item);
        const meetings = await query;
        res.json(meetings);
    } catch (error) {
        console.error("Could not list meetings:", error);
        res.status(500).json({ error: "Could not load meetings" });
    }
};

const createMeeting = async (req, res) => {
    try {
        const { title, agenda = "", startsAt: rawStartsAt, durationMinutes = 30, targetType, teamId, projectId, meetUrl = "" } = req.body;
        if (!String(title || "").trim()) return res.status(400).json({ error: "Meeting title is required" });
        const startsAt = new Date(rawStartsAt);
        if (!rawStartsAt || Number.isNaN(startsAt.getTime()) || startsAt.getTime() < Date.now() + 60000) {
            return res.status(400).json({ error: "Choose a meeting date and time at least one minute in the future" });
        }
        const duration = Number(durationMinutes);
        if (!Number.isInteger(duration) || duration < 15 || duration > 240) {
            return res.status(400).json({ error: "Meeting duration must be between 15 and 240 minutes" });
        }
        const cleanMeetUrl = String(meetUrl || "").trim();
        if (cleanMeetUrl) {
            let parsed;
            try { parsed = new URL(cleanMeetUrl); } catch { return res.status(400).json({ error: "Enter a valid Google Meet link" }); }
            if (parsed.protocol !== "https:" || !/(^|\.)meet\.google\.com$/i.test(parsed.hostname)) {
                return res.status(400).json({ error: "The meeting link must use meet.google.com" });
            }
        }

        const organizerEmployee = req.user.role === "employee" ? await getEmployeeFor(req.user) : null;
        let team = null;
        let project = null;
        let attendeeIds = [];
        let attendeePeople = [];

        if (targetType === "team") {
            if (!mongoose.isValidObjectId(teamId)) return res.status(400).json({ error: "Select a valid team" });
            team = await Team.findById(teamId).populate("members", "name email").populate("leader", "name email");
            if (!team) return res.status(404).json({ error: "Team not found" });
            if (req.user.role === "employee" && (!organizerEmployee || String(team.leader?._id || team.leader || "") !== String(organizerEmployee._id))) {
                return res.status(403).json({ error: "Only the team leader can schedule a meeting for this team" });
            }
            attendeePeople = [...(team.members || []), ...(team.leader ? [team.leader] : [])];
            attendeeIds = [...new Set(attendeePeople.map((person) => String(person._id)))];
        } else if (targetType === "project") {
            if (req.user.role !== "admin") return res.status(403).json({ error: "Only admins can schedule project-wide meetings" });
            if (!mongoose.isValidObjectId(projectId)) return res.status(400).json({ error: "Select a valid project" });
            project = await Project.findById(projectId);
            if (!project) return res.status(404).json({ error: "Project not found" });
            const projectTasks = await Task.find({ project: project._id }).select("assignedEmployeeId assignedEmployee team");
            const ids = projectTasks.map((task) => task.assignedEmployeeId).filter(Boolean).map(String);
            const names = projectTasks.map((task) => task.assignedEmployee).filter(Boolean);
            const assignedFilters = [
                ...(ids.length ? [{ _id: { $in: ids } }] : []),
                ...(names.length ? [{ name: { $in: names.map(NAME_REGEX) } }] : []),
            ];
            const assignedPeople = assignedFilters.length
                ? await Employee.find({ $or: assignedFilters }).select("name email")
                : [];

            // Project meetings include the assigned project members and the leaders of
            // the teams those members belong to, so team leads receive the invite too.
            const teamIds = [...new Set(projectTasks.map((task) => String(task.team || "")).filter(Boolean))];
            const teamFilters = [
                ...(teamIds.length ? [{ _id: { $in: teamIds } }] : []),
                ...(ids.length ? [{ members: { $in: ids } }, { leader: { $in: ids } }] : []),
            ];
            const projectTeams = teamFilters.length
                ? await Team.find({ $or: teamFilters }).select("leader")
                : [];
            const leaderIds = [...new Set(projectTeams.map((item) => String(item.leader || "")).filter(Boolean))];
            const teamLeaders = leaderIds.length
                ? await Employee.find({ _id: { $in: leaderIds } }).select("name email")
                : [];

            const peopleById = new Map();
            for (const person of [...assignedPeople, ...teamLeaders]) {
                if (person?._id) peopleById.set(String(person._id), person);
            }
            attendeePeople = [...peopleById.values()];
            attendeeIds = [...new Set(attendeePeople.map((person) => String(person._id)))];
            if (!attendeeIds.length) return res.status(400).json({ error: "This project has no assigned members yet" });
        } else {
            return res.status(400).json({ error: "Choose a team or project meeting" });
        }

        const meeting = await Meeting.create({
            title: String(title).trim(), agenda: String(agenda).trim(), startsAt,
            durationMinutes: duration, targetType, team: team?._id || null, project: project?._id || null,
            attendees: attendeeIds, organizer: req.user._id, organizerEmployee: organizerEmployee?._id || null,
            meetUrl: cleanMeetUrl,
            calendarUrl: makeCalendarUrl({ title: String(title).trim(), agenda: String(agenda).trim(), startsAt, durationMinutes: duration, attendees: attendeePeople }),
        });

        await notify(attendeeIds.filter((id) => id !== String(organizerEmployee?._id || "")).map((recipient) => ({
            recipient, type: "meeting_scheduled", title: `Meeting scheduled: ${meeting.title}`,
            message: `${startsAt.toLocaleString()} · ${duration} minutes`, team: team?._id || null, meeting: meeting._id,
        })));
        await meeting.populate(meetingPopulate);
        res.status(201).json(meeting);
    } catch (error) {
        console.error("Could not schedule meeting:", error);
        res.status(500).json({ error: "Could not schedule the meeting" });
    }
};

const updateMeetLink = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid meeting id" });
        const url = String(req.body.meetUrl || "").trim();
        let parsed;
        try { parsed = new URL(url); } catch { return res.status(400).json({ error: "Enter a valid Google Meet link" }); }
        if (parsed.protocol !== "https:" || !/(^|\.)meet\.google\.com$/i.test(parsed.hostname)) {
            return res.status(400).json({ error: "The meeting link must use meet.google.com" });
        }
        const meeting = await Meeting.findById(req.params.id);
        if (!meeting) return res.status(404).json({ error: "Meeting not found" });
        if (req.user.role !== "admin" && String(meeting.organizer) !== String(req.user._id)) {
            return res.status(403).json({ error: "Only the organizer or an admin can update the Meet link" });
        }
        meeting.meetUrl = url;
        await meeting.save();
        await meeting.populate(meetingPopulate);
        res.json(meeting);
    } catch (error) {
        console.error("Could not update Meet link:", error);
        res.status(500).json({ error: "Could not save the Meet link" });
    }
};

module.exports = { listMeetings, createMeeting, updateMeetLink };
