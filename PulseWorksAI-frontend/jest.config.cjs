module.exports = {
    testEnvironment: "node",
    testMatch: ["<rootDir>/src/**/*.test.[jt]s?(x)"],
    transform: {
        "^.+\\.[jt]sx?$": "babel-jest",
    },
    moduleNameMapper: {
        "^@/(.*)$": "<rootDir>/src/$1",
    },
    clearMocks: true,
    collectCoverageFrom: ["src/lib/**/*.{js,jsx}", "!src/lib/**/*.test.js"],
}
