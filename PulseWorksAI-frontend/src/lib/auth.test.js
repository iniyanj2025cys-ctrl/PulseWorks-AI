/** @jest-environment jsdom */

import { authHeaders, clearSession, getToken, getUser, homeFor, saveSession } from "./auth"

describe("auth session helpers", () => {
    beforeEach(() => {
        localStorage.clear()
        sessionStorage.clear()
    })

    test("stores a remembered session and creates an authorization header", () => {
        saveSession({ token: "sample-token", user: { id: "u1", name: "Iniya", role: "employee" } }, true)

        expect(getToken()).toBe("sample-token")
        expect(getUser()).toEqual({ id: "u1", name: "Iniya", role: "employee" })
        expect(localStorage.getItem("employeeName")).toBe("Iniya")
        expect(authHeaders({ "Content-Type": "application/json" })).toEqual({
            "Content-Type": "application/json",
            Authorization: "Bearer sample-token",
        })
    })

    test("stores a tab-only session and clears both storage locations", () => {
        saveSession({ token: "temporary-token", user: { id: "u2", name: "Admin", role: "admin" } }, false)
        expect(sessionStorage.getItem("token")).toBe("temporary-token")
        expect(localStorage.getItem("token")).toBeNull()
        expect(homeFor("admin")).toBe("/dashboard")
        expect(homeFor("employee")).toBe("/employee-dashboard")

        clearSession()
        expect(getToken()).toBeNull()
        expect(getUser()).toBeNull()
    })
})
