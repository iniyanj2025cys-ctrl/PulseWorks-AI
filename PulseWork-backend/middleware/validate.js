// validate(schema)  ->  checks req.body with a Zod schema.
//   bad input   : 400 { error: "first problem", errors: { field: "message", ... } }
//   good input  : req.body is replaced by the cleaned data (trimmed, lowercased email, unknown fields removed)
const validate = (schema) => (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
        const errors = {};
        result.error.issues.forEach((issue) => {
            const key = issue.path.join(".") || "form";
            if (!errors[key]) errors[key] = issue.message;
        });
        return res.status(400).json({ error: Object.values(errors)[0], errors });
    }
    req.body = result.data;
    next();
};

module.exports = { validate };
