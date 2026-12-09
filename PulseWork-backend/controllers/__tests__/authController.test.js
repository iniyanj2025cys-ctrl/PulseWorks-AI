jest.mock("../../model/user", () => ({ findOne: jest.fn() }))
jest.mock("../../model/employees", () => ({}))
jest.mock("../../config/logger", () => ({
    auditReq: jest.fn(),
    maskEmail: (email) => email,
    forReq: () => ({ error: jest.fn() }),
}))

const User = require("../../model/user")
const { login } = require("../authController")

const mockResponse = () => {
    const res = { status: jest.fn(), json: jest.fn() }
    res.status.mockReturnValue(res)
    return res
}

const mockLoginUser = (overrides = {}) => ({
    _id: "user-123",
    email: "person@example.com",
    name: "Test Person",
    role: "employee",
    failedLoginAttempts: 0,
    lockUntil: null,
    comparePassword: jest.fn().mockResolvedValue(false),
    save: jest.fn().mockResolvedValue(undefined),
    ...overrides,
})

const useUser = (user) => {
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) })
}

describe("login lockout", () => {
    beforeEach(() => {
        process.env.JWT_SECRET = "jest-test-secret-long-enough-for-signing-tokens"
    })

    afterEach(() => {
        delete process.env.JWT_SECRET
    })

    test("increments failed attempts and returns how many remain", async () => {
        const user = mockLoginUser()
        useUser(user)
        const req = { body: { email: user.email, password: "wrong-password" } }
        const res = mockResponse()

        await login(req, res)

        expect(user.failedLoginAttempts).toBe(1)
        expect(user.save).toHaveBeenCalledTimes(1)
        expect(res.status).toHaveBeenCalledWith(401)
        expect(res.json).toHaveBeenCalledWith({ error: "Invalid email or password", attemptsRemaining: 4 })
    })

    test("locks the account on the fifth failed password", async () => {
        const user = mockLoginUser({ failedLoginAttempts: 4 })
        useUser(user)
        const res = mockResponse()

        await login({ body: { email: user.email, password: "wrong-password" } }, res)

        expect(user.failedLoginAttempts).toBe(5)
        expect(user.lockUntil.getTime()).toBeGreaterThan(Date.now())
        expect(res.status).toHaveBeenCalledWith(423)
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.stringContaining("locked after 5 failed") }))
    })

    test("rejects an already locked account without checking its password", async () => {
        const user = mockLoginUser({ lockUntil: new Date(Date.now() + 60_000) })
        useUser(user)
        const res = mockResponse()

        await login({ body: { email: user.email, password: "any-password" } }, res)

        expect(user.comparePassword).not.toHaveBeenCalled()
        expect(res.status).toHaveBeenCalledWith(423)
    })

    test("clears the failed-attempt count after a correct password", async () => {
        const user = mockLoginUser({
            failedLoginAttempts: 3,
            comparePassword: jest.fn().mockResolvedValue(true),
        })
        useUser(user)
        const res = mockResponse()

        await login({ body: { email: user.email, password: "correct-password" } }, res)

        expect(user.failedLoginAttempts).toBe(0)
        expect(user.lockUntil).toBeNull()
        expect(user.save).toHaveBeenCalledTimes(1)
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ token: expect.any(String) }))
    })
})
