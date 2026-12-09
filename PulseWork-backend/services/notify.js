const Notification = require("../model/notification");
const { emitToEmployee } = require("./socket");

// Save one or more notifications in MongoDB and push them live via Socket.IO.
const notify = async (items) => {
    const list = Array.isArray(items) ? items.filter((x) => x && x.recipient) : items ? [items] : [];
    if (list.length === 0) return [];
    try {
        const created = await Notification.insertMany(list, { ordered: false });
        created.forEach((doc) => {
            emitToEmployee(doc.recipient, "notification", doc);
        });
        return created;
    } catch (error) {
        console.error("Error creating notifications:", error.message);
        return [];
    }
};

module.exports = { notify };
