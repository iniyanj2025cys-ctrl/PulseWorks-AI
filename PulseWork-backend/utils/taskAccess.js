const Employee = require("../model/employees");

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Find the Employee document matching a logged-in User (by email first, then name)
const getEmployeeFor = async (user) => {
    if (!user) return null;
    if (user.email) {
        const byEmail = await Employee.findOne({ email: String(user.email).trim().toLowerCase() });
        if (byEmail) return byEmail;
    }
    if (user.name) {
        return Employee.findOne({ name: new RegExp(`^${escapeRegex(user.name.trim())}$`, "i") });
    }
    return null;
};

module.exports = { getEmployeeFor };
