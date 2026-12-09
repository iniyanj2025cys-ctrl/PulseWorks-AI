const { z } = require("zod");
const { passwordChecks, MAX_LENGTH } = require("./passwordRules");

// missing / non-text values become "" so the message below is friendly instead of "Required"
const text = (schema) => z.preprocess((v) => (typeof v === "string" ? v : ""), schema);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emailField = text(
    z
        .string()
        .trim()
        .toLowerCase()
        .superRefine((value, ctx) => {
            // one clear message per case (the same on every zod version)
            const message = !value ? "Email is required" : value.length > 254 ? "Email is too long" : !EMAIL_RE.test(value) ? "Enter a valid email address" : null;
            if (message) ctx.addIssue({ code: "custom", message });
        })
);

// REGISTER: strong password rules. Everything else on the object is checked together.
const registerSchema = z
    .object({
        name: text(z.string().trim().min(2, "Name must be at least 2 characters").max(60, "Name is too long")),
        email: emailField,
        password: text(z.string().min(1, "Password is required").max(MAX_LENGTH, `Password can be at most ${MAX_LENGTH} characters`)),
        confirmPassword: z.string().optional(), // sent by the register page; API clients may leave it out
    })
    .superRefine((data, ctx) => {
        if (data.password) {
            const failed = passwordChecks(data.password, { name: data.name, email: data.email }).filter((c) => !c.ok);
            if (failed.length > 0) {
                ctx.addIssue({
                    code: "custom",
                    path: ["password"],
                    message: `Password needs: ${failed.map((c) => c.label).join(", ")}`,
                });
            }
        }
        if (data.confirmPassword !== undefined && data.confirmPassword !== data.password) {
            ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords do not match" });
        }
    });

// LOGIN: no strength rules here on purpose (old accounts must still be able to log in,
// and the login form should not reveal what the password rules are)
const loginSchema = z.object({
    email: emailField,
    password: text(z.string().min(1, "Password is required").max(128, "Password is too long")),
    role: z.enum(["admin", "employee"]).optional(),
});

module.exports = { registerSchema, loginSchema };
