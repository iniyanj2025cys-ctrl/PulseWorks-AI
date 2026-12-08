// src/lib/validation.js  -  password rules + register form schema (Zod)
//
// These rules are the SAME as the server's (backend/validators/passwordRules.js).
// The server always re-checks, this file only gives instant feedback while typing.
// Install once:  npm i zod
import { z } from "zod"

export const MIN_LENGTH = 12
export const MAX_LENGTH = 64

// words that make a password guessable, even with digits/symbols swapped in (P@ssw0rd -> password)
const BANNED_PARTS = ["password", "qwerty", "asdfgh", "zxcvb", "letmein", "iloveyou", "welcome", "pulseworks", "changeme", "administrator"]
const COMMON_EXACT = ["admin", "login", "master", "dragon", "monkey", "secret", "shadow", "sunshine", "princess", "football", "baseball", "superman", "batman", "starwars", "trustno", "whatever", "freedom", "hello", "abc", "computer", "internet", "cricket", "chennai", "india"]

const normalize = (pw) =>
    pw
        .toLowerCase()
        .replace(/[@4]/g, "a")
        .replace(/0/g, "o")
        .replace(/[1!|]/g, "i")
        .replace(/3/g, "e")
        .replace(/[5$]/g, "s")
        .replace(/7/g, "t")
        .replace(/[^a-z]/g, "")

export const isCommon = (pw) => {
    const base = normalize(pw)
    return BANNED_PARTS.some((w) => base.includes(w)) || COMMON_EXACT.includes(base)
}

const KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"]

// aaaa, 1111 (repeats)  and  1234, abcd, 4321, qwer, asdf (sequences) of 4 or more
export const hasRepeatOrSequence = (pw) => {
    if (/(.)\1{3,}/.test(pw)) return true
    const s = pw.toLowerCase()
    for (let i = 0; i + 3 < s.length; i++) {
        const w = s.slice(i, i + 4)
        if (/^[a-z0-9]{4}$/.test(w)) {
            const c = [...w].map((ch) => ch.charCodeAt(0))
            const up = c.every((x, j) => j === 0 || x === c[j - 1] + 1)
            const down = c.every((x, j) => j === 0 || x === c[j - 1] - 1)
            if (up || down) return true
        }
        if (KEYBOARD_ROWS.some((row) => row.includes(w) || [...row].reverse().join("").includes(w))) return true
    }
    return false
}

// the user's own name / email must not be inside the password
export const containsPersonal = (pw, { name = "", email = "" } = {}) => {
    const lower = pw.toLowerCase()
    const local = String(email).split("@")[0].toLowerCase()
    const parts = [...String(name).toLowerCase().split(/\s+/).filter((p) => p.length >= 3), ...local.split(/[^a-z0-9]+/).filter((p) => p.length >= 4)]
    if (local.length >= 4) parts.push(local)
    return parts.some((p) => lower.includes(p))
}

// every rule with a pass/fail flag (shown as a live checklist)
export const passwordChecks = (password, who = {}) => {
    const pw = String(password ?? "")
    return [
        { id: "length", label: `${MIN_LENGTH}-${MAX_LENGTH} characters`, ok: pw.length >= MIN_LENGTH && pw.length <= MAX_LENGTH },
        { id: "lower", label: "a lowercase letter", ok: /[a-z]/.test(pw) },
        { id: "upper", label: "an uppercase letter", ok: /[A-Z]/.test(pw) },
        { id: "number", label: "a number", ok: /\d/.test(pw) },
        { id: "special", label: "a special character (! @ # $ % ...)", ok: /[^A-Za-z0-9\s]/.test(pw) },
        { id: "nospace", label: "no spaces", ok: !/\s/.test(pw) },
        { id: "common", label: "not a common or guessable password", ok: !isCommon(pw) },
        { id: "pattern", label: "no repeats or sequences like aaaa, 1234, qwer", ok: !hasRepeatOrSequence(pw) },
        { id: "personal", label: "does not contain your name or email", ok: !containsPersonal(pw, who) },
    ]
}

// 0 = empty, 1 = Weak, 2 = Fair, 3 = Good, 4 = Strong
export const passwordStrength = (password, who = {}) => {
    if (!password) return { score: 0, label: "" }
    const failed = passwordChecks(password, who).filter((c) => !c.ok).length
    if (failed >= 3) return { score: 1, label: "Weak" }
    if (failed > 0) return { score: 2, label: "Fair" }
    return password.length >= 16 ? { score: 4, label: "Strong" } : { score: 3, label: "Good" }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// REGISTER FORM  (field names match the form state on the register page)
export const registerSchema = z
    .object({
        fullName: z.string().trim().min(2, "Enter your full name").max(60, "Name is too long"),
        email: z
            .string()
            .trim()
            .superRefine((value, ctx) => {
                const message = !value ? "Email is required" : !EMAIL_RE.test(value) ? "Enter a valid email address" : null
                if (message) ctx.addIssue({ code: "custom", message })
            }),
        password: z.string().min(1, "Password is required"),
        confirmPassword: z.string(),
    })
    .superRefine((data, ctx) => {
        if (data.password && passwordChecks(data.password, { name: data.fullName, email: data.email }).some((c) => !c.ok)) {
            ctx.addIssue({ code: "custom", path: ["password"], message: "Password does not meet all the requirements below" })
        }
        if (data.confirmPassword !== data.password) {
            ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords do not match" })
        }
    })
