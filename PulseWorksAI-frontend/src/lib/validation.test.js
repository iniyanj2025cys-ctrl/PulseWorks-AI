import {
    containsPersonal,
    hasRepeatOrSequence,
    isCommon,
    passwordChecks,
    passwordStrength,
    registerSchema,
} from "./validation"

describe("password validation helpers", () => {
    test("accepts a strong password that meets every rule", () => {
        const password = "Mango!River8Cloud"
        expect(passwordChecks(password)).toEqual(expect.arrayContaining([
            expect.objectContaining({ id: "length", ok: true }),
            expect.objectContaining({ id: "upper", ok: true }),
            expect.objectContaining({ id: "lower", ok: true }),
            expect.objectContaining({ id: "number", ok: true }),
            expect.objectContaining({ id: "special", ok: true }),
            expect.objectContaining({ id: "common", ok: true }),
            expect.objectContaining({ id: "pattern", ok: true }),
        ]))
        expect(passwordStrength(password).label).toBe("Strong")
    })

    test("detects common passwords and sequential/repeated characters", () => {
        expect(isCommon("P@ssw0rd!!")).toBe(true)
        expect(hasRepeatOrSequence("xxxxSecure9!")).toBe(true)
        expect(hasRepeatOrSequence("River!9")).toBe(false)
    })

    test("rejects passwords containing the user's personal information", () => {
        expect(containsPersonal("Iniya!Cloud2026", { name: "Iniya Kumar" })).toBe(true)
        expect(containsPersonal("Mango!River8Cloud", { name: "Iniya Kumar", email: "iniya@example.com" })).toBe(false)
    })

    test("register schema reports password and confirmation errors", () => {
        const result = registerSchema.safeParse({
            fullName: "Iniya Kumar",
            email: "iniya@example.com",
            password: "weak",
            confirmPassword: "different",
        })
        expect(result.success).toBe(false)
        expect(result.error.issues.map((issue) => issue.path[0])).toEqual(expect.arrayContaining(["password", "confirmPassword"]))
    })
})
