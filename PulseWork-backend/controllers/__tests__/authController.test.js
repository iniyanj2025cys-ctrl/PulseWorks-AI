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
    comparePassword: jest.fn().mockResolvedValue(false),
    save: jest.fn().mockResolvedValue(undefined),
    ...overrides,
})

const useUser = (user) => {
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) })
}

describe("login authentication", () => {
    beforeEach(() => {
        process.env.JWT_SECRET = "jest-test-secret-long-enough-for-signing-tokens"
    })

    afterEach(() => {
        delete process.env.JWT_SECRET
    })

    test("returns a generic error for an incorrect password without locking the account", async () => {
        const user = mockLoginUser()
        useUser(user)
        const req = { body: { email: user.email, password: "wrong-password" } }
        const res = mockResponse()

        await login(req, res)

        expect(user.save).not.toHaveBeenCalled()
        expect(res.status).toHaveBeenCalledWith(401)
        expect(res.json).toHaveBeenCalledWith({ error: "Invalid email or password" })
    })

    test("continues to reject incorrect passwords normally after five attempts", async () => {
        const user = mockLoginUser()
        useUser(user)
        const req = { body: { email: user.email, password: "wrong-password" } }

        for (let attempt = 0; attempt < 5; attempt += 1) {
            const res = mockResponse()
            await login(req, res)
            expect(res.status).toHaveBeenCalledWith(401)
            expect(res.json).toHaveBeenCalledWith({ error: "Invalid email or password" })
        }
        expect(user.save).not.toHaveBeenCalled()
    })

    test("allows login with the correct password", async () => {
        const user = mockLoginUser({
            comparePassword: jest.fn().mockResolvedValue(true),
        })
        useUser(user)
        const res = mockResponse()

        await login({ body: { email: user.email, password: "correct-password" } }, res)

        expect(user.save).not.toHaveBeenCalled()
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ token: expect.any(String) }))
    })
})
