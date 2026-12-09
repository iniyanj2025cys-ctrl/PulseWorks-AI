const helmet = require("helmet");

// security headers for every response (the old console.log lines were removed: they only added noise to the logs)
const helmetConfig = helmet();

module.exports = helmetConfig;
