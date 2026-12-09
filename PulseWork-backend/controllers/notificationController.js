const mongoose = require("mongoose");
const Notification = require("../model/notification");
const { getEmployeeFor } = require("../utils/taskAccess");

// GET /api/notifications  -> my latest notifications + unread count
const list = async (req, res) => {
    try {
        const me = await getEmployeeFor(req.user);
        if (!me) return res.json({ notifications: [], unread: 0 });

        const [notifications, unread] = await Promise.all([
            Notification.find({ recipient: me._id }).sort({ createdAt: -1 }).limit(30).lean(),
            Notification.countDocuments({ recipient: me._id, read: false }),
        ]);
        res.json({ notifications, unread });
    } catch (error) {
        console.error("Error loading notifications:", error);
        res.status(500).json({ error: "Internal server error" });
    }
};

// PATCH /api/notifications/:id/read
const markRead = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid id" });
        const me = await getEmployeeFor(req.user);
        if (!me) return res.json({ ok: true });
        await Notification.updateOne({ _id: req.params.id, recipient: me._id }, { $set: { read: true } });
        res.json({ ok: true });
    } catch (error) {
        console.error("Error marking notification:", error);
        res.status(500).json({ error: "Internal server error" });
    }
};

// PATCH /api/notifications/read-all
const markAllRead = async (req, res) => {
    try {
        const me = await getEmployeeFor(req.user);
        if (!me) return res.json({ ok: true });
        await Notification.updateMany({ recipient: me._id, read: false }, { $set: { read: true } });
        res.json({ ok: true });
    } catch (error) {
        console.error("Error marking notifications:", error);
        res.status(500).json({ error: "Internal server error" });
    }
};

module.exports = { list, markRead, markAllRead };
