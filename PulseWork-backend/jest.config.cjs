module.exports = {
    testEnvironment: "node",
    testMatch: ["<rootDir>/**/*.test.js"],
    testPathIgnorePatterns: ["/node_modules/"],
    clearMocks: true,
    collectCoverageFrom: [
        "controllers/**/*.js",
        "utils/**/*.js",
        "config/**/*.js",
        "!**/*.test.js",
    ],
}
