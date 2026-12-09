// Logs one line for every request (method, path, status, time, who) and gives each request an id.
//   - the id comes back to the browser in the X-Request-Id header and in error responses,
//     so "something failed at 10:42" can be traced to the exact log lines
//   - req.log is a logger that already carries that id:   req.log.info("...")
//   - request bodies, query strings and headers are NEVER logged
const { randomUUID } = require("crypto");
const logger = require("../config/logger");

const SKIP_PATHS = new Set(["/health", "/favicon.ico"]);
const SLOW_MS = Number(process.env.SLOW_REQUEST_MS) || 1000;

const requestLogger = (req, res, next) => {
    // keep an id sent by a proxy / the browser when it looks sane, otherwise make a new one
    const incoming = req.headers["x-request-id"];
    req.id = typeof incoming === "string" && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    res.setHeader("X-Request-Id", req.id);
    req.log = logger.child({ requestId: req.id });

    const path = logger.pathOf(req);
    if (SKIP_PATHS.has(path)) return next();

    const started = process.hrtime.bigint();

    res.on("finish", () => {
        const durationMs = Math.round(Number(process.hrtime.bigint() - started) / 1e5) / 10;
        const status = res.statusCode;
        const slow = status < 400 && durationMs > SLOW_MS;
        const level = status >= 500 ? "error" : status >= 400 || slow ? "warn" : "http";

        // req.log may have been upgraded by verifyToken (adds userId + role)
        (req.log || logger).log(level, `${req.method} ${path} ${status} ${durationMs}ms${slow ? " (slow)" : ""}`, {
            method: req.method,
            path,
            status,
            durationMs,
            ip: req.ip,
            userId: req.user ? String(req.user._id) : undefined,
            role: req.user ? req.user.role : undefined,
            contentLength: res.getHeader("content-length"),
            userAgent: String(req.headers["user-agent"] || "").slice(0, 120) || undefined,
            slow: slow || undefined,
        });
    });

    // the browser went away before we answered
    res.on("close", () => {
        if (!res.writableEnded) {
            req.log.warn(`${req.method} ${path} aborted by the client`, { method: req.method, path, aborted: true });
        }
    });

    next();
};

module.exports = requestLogger;
