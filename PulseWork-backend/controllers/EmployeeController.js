const Employee = require("../model/employees");
const Task = require("../model/tasks");
const Team = require("../model/team");
const User = require("../model/user");

// turn Mongoose errors into clear API responses
const handleError = (res, error, action) => {
    console.error(`Error ${action}:`, error);
    if (error.code === 11000) {
        return res.status(409).json({ error: "An employee with this email already exists" });
    }
    if (error.name === "ValidationError") {
        return res.status(400).json({ error: error.message });
    }
    if (error.name === "CastError") {
        return res.status(400).json({ error: "Invalid employee id" });
    }
    res.status(500).json({ error: "Internal server error" });
};

//Get all employees
const getEmployees = (req, res) => {
    Employee.find()
        .sort({ name: 1 })
        .then((employees) => res.json(employees))
        .catch((error) => handleError(res, error, "fetching employees"));
};

//Get employee by ID
const getEmployeeById = (req, res) => {
    Employee.findById(req.params.id)
        .then((employee) => {
            if (!employee) {
                return res.status(404).json({ error: "Employee not found" });
            }
            res.json(employee);
        })
        .catch((error) => handleError(res, error, "fetching employee"));
};

//Create a new employee
const createEmployee = (req, res) => {
    const { name, email } = req.body;
    new Employee({ name, email })
        .save()
        .then((employee) => res.status(201).json(employee))
        .catch((error) => handleError(res, error, "creating employee"));
};

//Update an employee
//Tasks are linked to employees by NAME, so when the name changes the
//same new name is applied to that employee's tasks.
const updateEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, email } = req.body;

        const existing = await Employee.findById(id);
        if (!existing) {
            return res.status(404).json({ error: "Employee not found" });
        }
        const oldName = existing.name;
        const oldEmail = existing.email;

        if (name !== undefined) existing.name = name;
        if (email !== undefined) existing.email = email;
        const employee = await existing.save();

        if (oldName !== employee.name) {
            await Task.updateMany(
                { assignedEmployee: oldName },
                { $set: { assignedEmployee: employee.name } }
            );
        }
        // keep the login account in sync with the employee record
        await User.updateOne({ email: oldEmail }, { $set: { name: employee.name, email: employee.email } });
        res.json(employee);
    } catch (error) {
        handleError(res, error, "updating employee");
    }
};

//Delete an employee (their tasks are kept)
const deleteEmployee = async (req, res) => {
    try {
        const employee = await Employee.findByIdAndDelete(req.params.id);
        if (!employee) {
            return res.status(404).json({ error: "Employee not found" });
        }
        await Team.updateMany({ members: employee._id }, { $pull: { members: employee._id } });
        res.json(employee);
    } catch (error) {
        handleError(res, error, "deleting employee");
    }
};

module.exports = {
    getEmployees,
    createEmployee,
    updateEmployee,
    deleteEmployee,
    getEmployeeById,
};
