// One-time migration:  node scripts/linkTasksToEmployees.js
// Older tasks only know the employee NAME. This links each of them to the Employee record
// (assignedEmployeeId) when exactly ONE employee has that name. Safe to run more than once.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "uploads", ".env") });

const mongoose = require("mongoose");
const mongoDB = require("../config/dbConfig");
const Task = require("../model/tasks");
const Employee = require("../model/employees");

(async () => {
    await mongoDB();

    const employees = await Employee.find();
    const byName = {};
    employees.forEach((e) => {
        const key = e.name.trim().toLowerCase();
        (byName[key] ||= []).push(e);
    });

    const unlinked = await Task.find({ assignedEmployeeId: null });
    console.log(`Tasks without an employee link: ${unlinked.length}`);

    let linked = 0;
    const skipped = {};
    for (const task of unlinked) {
        const key = String(task.assignedEmployee).trim().toLowerCase();
        const matches = byName[key] || [];
        if (matches.length === 1) {
            task.assignedEmployeeId = matches[0]._id;
            task.assignedEmployee = matches[0].name;
            await task.save();
            linked++;
        } else {
            skipped[task.assignedEmployee] = matches.length === 0 ? "no employee with this name" : "several employees share this name";
        }
    }

    console.log(`Linked: ${linked}`);
    Object.entries(skipped).forEach(([name, why]) => console.log(`  skipped "${name}": ${why}`));

    await mongoose.disconnect();
    process.exit(0);
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
