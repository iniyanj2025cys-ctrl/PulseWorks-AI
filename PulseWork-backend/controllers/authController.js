const jwt = require("jsonwebtoken");
const User = require("../model/user");
const Employee = require("../model/employees");
const logger = require("../config/logger");

const signToken = (user) =>
    jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || "1d",
    });

const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role });

// POST /api/auth/register  -> public sign-up always creates an EMPLOYEE (role in the body is ignored)
//   body is validated by validators/authSchemas.js (strong password rules) before this runs
const register = async (req, res) => {
    try {
        // already checked and cleaned by validate(registerSchema): strong password, trimmed name, lowercase email
        const { name, email, password } = req.body;

        if (await User.findOne({ email })) {
            logger.auditReq(req, "registration_failed", { email: logger.maskEmail(email), reason: "duplicate_account" }, "warn");
            return res.status(409).json({ error: "An account with this email already exists" });
        }

        // link to the Employee collection (tasks are assigned by employee name)
        let employee = await Employee.findOne({ email });
        if (!employee) employee = await Employee.create({ name, email });

        const user = await User.create({ name: employee.name, email, password, role: "employee" });
        logger.auditReq(req, "registration_succeeded", { userId: String(user._id), role: user.role, email: logger.maskEmail(email) });
        res.status(201).json({ token: signToken(user), user: publicUser(user) });
    } catch (error) {
        logger.forReq(req).error("Registration failed", { err: error });
        if (error.code === 11000) {
            logger.auditReq(req, "registration_failed", { email: logger.maskEmail(req.body?.email), reason: "duplicate_account" }, "warn");
            return res.status(409).json({ error: "An account with this email already exists" });
        }
        logger.auditReq(req, "registration_failed", { email: logger.maskEmail(req.body?.email), reason: "server_error" }, "error");
        res.status(500).json({ error: "Could not create account" });
    }
};

// POST /api/auth/login  { email, password, role? }
const login = async (req, res) => {
    try {
        const { email, password, role } = req.body; // cleaned by validate(loginSchema); role = choice on the login page (optional)

        const user = await User.findOne({ email }).select("+password");
        // same message for "no such user" and "wrong password"
        if (!user) {
            logger.auditReq(req, "login_failed", { email: logger.maskEmail(email), reason: "account_not_found" }, "warn");
            return res.status(401).json({ error: "Invalid email or password" });
        }
        if (!(await user.comparePassword(password))) {
            logger.auditReq(req, "login_failed", {
                userId: String(user._id),
                email: logger.maskEmail(email),
                reason: "invalid_password",
            }, "warn");
            return res.status(401).json({ error: "Invalid email or password" });
        }
        if (role && role !== user.role) {
            // only reached with the correct password, so it is safe to tell them which role to pick
            logger.auditReq(req, "login_denied", { userId: String(user._id), email: logger.maskEmail(email), selectedRole: role, actualRole: user.role, reason: "role_mismatch" }, "warn");
            return res.status(403).json({ error: `This is an ${user.role} account. Choose "${user.role === "admin" ? "Admin" : "Employee"}" above and sign in again.` });
        }

        logger.auditReq(req, "login_succeeded", { userId: String(user._id), role: user.role, email: logger.maskEmail(email) });
        res.json({ token: signToken(user), user: publicUser(user) });
    } catch (error) {
        logger.forReq(req).error("Login request failed", { err: error });
        res.status(500).json({ error: "Could not log in" });
    }
};

// GET /api/auth/me
const me = (req, res) => res.json({ user: publicUser(req.user) });

module.exports = { register, login, me };
