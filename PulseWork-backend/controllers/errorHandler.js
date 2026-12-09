// Last two middlewares of the app:  notFound (unknown URL)  and  errorHandler (anything that threw).
// Every error is logged with its request id, and the browser gets a clean JSON answer.
const logger = require("../config/logger");

const notFound = (req, res) => {
    logger.forReq(req).warn(`Route not found: ${req.method} ${logger.pathOf(req)}`, { method: req.method });
    res.status(404).json({ error: "Route not found", requestId: req.id });
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);

    let status = err.status || err.statusCode || 500;
    let message = status >= 500 ? "Internal server error" : err.message;

    if (err.type === "entity.parse.failed") {
        status = 400;
        message = "Request body is not valid JSON";
    } else if (err.type === "entity.too.large") {
        status = 413;
        message = "Request body is too large";
    } else if (err.name === "MulterError") {
        status = 400;
    }

    const path = logger.pathOf(req);
    logger.forReq(req).log(status >= 500 ? "error" : "warn", `Request failed: ${req.method} ${path}`, { err, status });

    res.status(status).json({ error: message, requestId: req.id });
};

module.exports = { notFound, errorHandler };
