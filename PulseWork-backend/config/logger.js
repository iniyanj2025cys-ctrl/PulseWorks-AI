// Winston logger used by the whole backend.
//
//   const logger = require("../config/logger");
//   logger.info("Task created", { taskId });
//   logger.error("Could not save task", { err: error });           // pass errors as { err }
//   logger.audit("task_deleted", { taskId, by: userId });          // security / admin trail
//   const log = logger.forReq(req); log.warn("...");               // adds the request id automatically
//
// Where it writes (daily files, old ones are zipped and deleted automatically):
//   logs/combined-YYYY-MM-DD.log    info, warn, error ... (everything except request lines)
//   logs/http-YYYY-MM-DD.log        one line per request
//   logs/error-YYYY-MM-DD.log       errors only
//   logs/audit-YYYY-MM-DD.log       logins, admin actions, access denied (kept longer)
//   logs/exceptions-... / rejections-...   crashes the code did not catch
//
// Settings (uploads/.env, all optional):
//   LOG_LEVEL        error | warn | info | http | verbose | debug   (default: debug, or http in production)
//   LOG_DIR          folder for the files                              (default: <project>/logs)
//   LOG_RETENTION    how long to keep normal logs, e.g. 14d            (default: 14d)
//   AUDIT_RETENTION  how long to keep the audit log                    (default: 90d)
//   LOG_MAX_SIZE     rotate a file when it reaches this size           (default: 20m)
//   LOG_CONSOLE      false = write to files only                       (default: true)
//
// Secrets never reach the files: passwords, tokens, API keys, cookies and
// "Authorization" values are replaced with [REDACTED] before anything is written.

const fs = require("fs");
const path = require("path");
const winston = require("winston");
require("winston-daily-rotate-file");

const { combine, timestamp, errors, json, printf, colorize } = winston.format;

const isProd = process.env.NODE_ENV === "production";
const LOG_DIR = path.resolve(process.env.LOG_DIR || path.join(__dirname, "..", "logs"));
const LEVEL = process.env.LOG_LEVEL || (isProd ? "http" : "debug");
const RETENTION = process.env.LOG_RETENTION || "14d";
const AUDIT_RETENTION = process.env.AUDIT_RETENTION || "90d";
const MAX_SIZE = process.env.LOG_MAX_SIZE || "20m";
const CONSOLE = String(process.env.LOG_CONSOLE).toLowerCase() !== "false";

fs.mkdirSync(LOG_DIR, { recursive: true });

/* ---------- keep secrets out of the logs ---------- */
const SENSITIVE_KEY = /pass(word|wd)?$|token|authorization|cookie|secret|api[-_]?key|jwt|credential|otp|cvv|^pwd$/i;

// secrets that can hide inside text (error messages, URLs, stack traces)
const scrubString = (text) =>
    text
        .replace(/(mongodb(?:\+srv)?:\/\/[^:@/\s]+:)[^@\s]+@/gi, "$1[REDACTED]@") // user:password@ in a connection string
        .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
        .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, "[JWT]")
        .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[API_KEY]")
        .replace(/sk-[A-Za-z0-9_-]{20,}/g, "[API_KEY]");

const MAX_STRING = 1000;

const redact = (value, depth = 0, seen = new WeakSet()) => {
    if (value === null || value === undefined) return value;
    if (typeof value === "string") {
        const clean = scrubString(value);
        return clean.length > MAX_STRING ? `${clean.slice(0, MAX_STRING)}...(+${clean.length - MAX_STRING} chars)` : clean;
    }
    if (typeof value !== "object") return value;
    if (value instanceof Date) return value.toISOString();
    if (Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`;
    if (typeof value.toHexString === "function") return value.toHexString(); // Mongo ObjectId
    if (value instanceof Error) {
        return {
            name: value.name,
            message: scrubString(String(value.message)),
            code: value.code,
            status: value.status || value.statusCode,
            stack: value.stack ? scrubString(value.stack) : undefined,
        };
    }
    if (seen.has(value)) return "[Circular]";
    if (depth >= 5) return "[Object]";
    seen.add(value);

    if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1, seen));
    if (typeof value.toJSON === "function") return redact(value.toJSON(), depth + 1, seen); // Mongoose documents

    const out = {};
    for (const [key, v] of Object.entries(value)) {
        out[key] = SENSITIVE_KEY.test(key) ? "[REDACTED]" : redact(v, depth + 1, seen);
    }
    return out;
};

const sanitize = winston.format((info) => {
    for (const key of Object.keys(info)) {
        if (key === "level" || key === "timestamp") continue;
        info[key] = SENSITIVE_KEY.test(key) ? "[REDACTED]" : redact(info[key]);
    }
    return info;
});

/* ---------- formats ---------- */
const only = (test) => winston.format((info) => (test(info) ? info : false))();

// readable line for the console while developing
const prettyConsole = printf(({ timestamp: time, level, message, requestId, category, err, stack, ...meta }) => {
    const rid = requestId ? ` [${String(requestId).slice(0, 8)}]` : "";
    const cat = category ? ` (${category})` : "";
    const rest = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
    const trace = (err && err.stack) || stack;
    return `${String(time).slice(11, 19)} ${level}${cat}${rid} ${message}${rest}${trace ? `\n${trace}` : ""}`;
});

/* ---------- files (rotate every day, zip old ones, delete after the retention time) ---------- */
const rotating = (name, { retention = RETENTION, level, format } = {}) =>
    new winston.transports.DailyRotateFile({
        dirname: LOG_DIR,
        filename: `${name}-%DATE%.log`,
        datePattern: "YYYY-MM-DD",
        zippedArchive: true,
        maxSize: MAX_SIZE,
        maxFiles: retention,
        level,
        format: format || json(),
    });

const transports = [
    rotating("combined", { format: combine(only((i) => i.level !== "http"), json()) }),
    rotating("http", { format: combine(only((i) => i.level === "http"), json()) }),
    rotating("error", { level: "error" }),
    rotating("audit", { retention: AUDIT_RETENTION, format: combine(only((i) => i.category === "audit"), json()) }),
];

if (CONSOLE) {
    transports.push(
        new winston.transports.Console({
            format: isProd ? json() : combine(colorize({ level: true }), prettyConsole),
        })
    );
}

const logger = winston.createLogger({
    level: LEVEL,
    defaultMeta: { service: "pulseworks-api" },
    format: combine(timestamp(), errors({ stack: true }), sanitize()),
    transports,
    // crashes nobody caught: written to their own files, then the process exits
    exceptionHandlers: [rotating("exceptions", { level: "error" }), ...(CONSOLE ? [new winston.transports.Console()] : [])],
    rejectionHandlers: [rotating("rejections", { level: "error" }), ...(CONSOLE ? [new winston.transports.Console()] : [])],
});

/* ---------- helpers ---------- */

// audit trail: who did what. level = "info" normally, "warn" for failures / denied access
logger.audit = (event, meta = {}, level = "info") => logger.log(level, event, { category: "audit", ...meta });

// the request's own logger (carries the request id), or the global one
logger.forReq = (req) => (req && req.log) || logger;

// audit with the request details filled in (ip, request id, logged-in user)
logger.auditReq = (req, event, meta = {}, level = "info") =>
    logger.audit(
        event,
        { requestId: req && req.id, ip: req && req.ip, userId: req && req.user ? String(req.user._id) : undefined, ...meta },
        level
    );

// the URL path without the query string (query strings can carry secrets, so they are never logged)
logger.pathOf = (req) => String((req && (req.originalUrl || req.url)) || "").split("?")[0];

// "iniya.nj@example.com" -> "in***@example.com"  (so logs do not hold full email addresses)
logger.maskEmail = (email) => {
    const [name = "", domain = ""] = String(email || "").split("@");
    return domain ? `${name.slice(0, 2)}***@${domain}` : "***";
};

// flush every file, then exit
logger.shutdown = (code = 0) => {
    let done = false;
    const exit = () => {
        if (!done) {
            done = true;
            process.exit(code);
        }
    };
    logger.on("finish", () => setTimeout(exit, 100));
    logger.end();
    setTimeout(exit, 2000);
};

logger.settings = { dir: LOG_DIR, level: LEVEL, retention: RETENTION, auditRetention: AUDIT_RETENTION, maxSize: MAX_SIZE, console: CONSOLE };

module.exports = logger;
