import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Eye, EyeOff, ArrowRight, Check, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { API_URL, getToken, getUser, homeFor, isTokenExpired, saveSession } from "@/lib/auth"
import { passwordChecks, passwordStrength, registerSchema } from "@/lib/validation"

/*
  PALETTE (same as the login page)
  ink #1F1220 | night #2B1A2D | plum #6B4A6C | mauve #7D557A
  orchid #8A5F88 | line #D8C2D6 | mist #F7F1F6 | lilac #E3D1E1

  Public sign-up always creates an EMPLOYEE account (the server ignores any role).
  Admin accounts are created once with:  node scripts/createAdmin.js

  Props (all optional):
    onLogin()  -> opens the login page (defaults to the /login route)
*/

const inputClass =
    "h-12 rounded-xl border-[#D8C2D6] bg-white text-[#1F1220] placeholder:text-[#7D557A]/50 focus-visible:border-[#8A5F88] focus-visible:ring-[#C89BC0]/50"

const errCls = "text-xs font-medium text-[#B83A7A]"


function PasswordField({ id, label, placeholder, value, onChange, error, children, autoComplete = "new-password" }) {
    const [show, setShow] = useState(false)
    return (
        <div className="grid gap-2">
            <Label htmlFor={id} className="text-[#1F1220]">{label}</Label>
            <div className="relative">
                <Input
                    id={id}
                    type={show ? "text" : "password"}
                    placeholder={placeholder}
                    value={value}
                    onChange={onChange}
                    autoComplete={autoComplete}
                    className={`${inputClass} pr-12`}
                />
                <button
                    type="button"
                    onClick={() => setShow(!show)}
                    aria-label={show ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7D557A] transition hover:text-[#1F1220]"
                >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
            </div>
            {error && <p className={errCls}>{error}</p>}
            {children}
        </div>
    )
}

const STRENGTH_COLOR = { 1: "bg-[#B83A7A]", 2: "bg-[#E58AB4]", 3: "bg-[#8A5F88]", 4: "bg-[#2B1A2D]" }

// live strength bar + the list of password rules (green tick = done)
function PasswordChecklist({ password, who }) {
    const checks = passwordChecks(password, who)
    const { score, label } = passwordStrength(password, who)
    return (
        <div data-testid="pw-checklist" className="rounded-xl border border-[#D8C2D6] bg-white/60 p-3">
            <div className="flex items-center gap-3">
                <div className="flex flex-1 gap-1">
                    {[1, 2, 3, 4].map((n) => (
                        <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= score ? STRENGTH_COLOR[score] : "bg-[#E3D1E1]"}`} />
                    ))}
                </div>
                <span data-testid="pw-strength" className="text-xs font-semibold text-[#2B1A2D]">{label}</span>
            </div>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                {checks.map((c) => (
                    <li key={c.id} data-ok={c.ok} className={`flex items-start gap-1.5 text-xs ${c.ok ? "text-[#2B1A2D]" : "text-[#7D557A]"}`}>
                        {c.ok ? <Check size={13} className="mt-0.5 shrink-0 text-[#6B4A6C]" /> : <X size={13} className="mt-0.5 shrink-0 text-[#B83A7A]" />}
                        {c.label[0].toUpperCase() + c.label.slice(1)}
                    </li>
                ))}
            </ul>
        </div>
    )
}

export default function RegisterDemo({ onLogin }) {
    const navigate = useNavigate()

    const [fullName, setFullName] = useState("")
    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [terms, setTerms] = useState(false)
    const [errors, setErrors] = useState({})
    const [serverError, setServerError] = useState("")
    const [submitting, setSubmitting] = useState(false)

    // already logged in with a valid token -> skip the register page
    useEffect(() => {
        const u = getUser()
        if (getToken() && u && !isTokenExpired()) navigate(homeFor(u.role), { replace: true })
    }, [navigate])

    // Zod checks every field; the strong-password rules live in @/lib/validation (same as the server)
    const validate = () => {
        const e = {}
        const result = registerSchema.safeParse({ fullName, email, password, confirmPassword })
        if (!result.success) {
            result.error.issues.forEach((issue) => {
                const key = String(issue.path[0])
                if (!e[key]) e[key] = issue.message
            })
        }
        if (!terms) e.terms = "You must accept the terms to continue"
        return e
    }

    const handleSubmit = async (ev) => {
        ev.preventDefault()
        setServerError("")
        const e = validate()
        setErrors(e)
        if (Object.keys(e).length > 0) return

        setSubmitting(true)
        try {
            const res = await fetch(`${API_URL}/auth/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: fullName.trim(),
                    email: email.trim().toLowerCase(),
                    password,
                    confirmPassword,
                }),
            })
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not create your account")

            // the server logs the new employee in right away
            saveSession(body, true)
            navigate(homeFor(body.user.role), { replace: true })
        } catch (error) {
            console.error("Register error:", error)
            setServerError(
                error instanceof TypeError
                    ? "Cannot reach the server. Check that the backend is running."
                    : error.message || "Something went wrong. Please try again."
            )
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="min-h-screen flex bg-[#F7F1F6]">

            {/* LEFT SIDE: photo with no shade, dark text */}
            <div className="hidden md:flex w-1/2 relative overflow-hidden">

                <img
                    src="/workspace3.jpg"
                    alt="Workspace"
                    className="absolute inset-0 w-full h-full object-cover"
                />

                <div className="relative z-10 flex flex-col justify-between p-10 w-full">

                    {/* Logo */}
                    <div className="flex items-center gap-2.5">
                        <img src="/logo.png" alt="" className="h-10 w-10 object-contain drop-shadow-md" />
                        <h1 className="text-2xl font-bold tracking-wide text-[#1F1220]">
                            Pulse<span className="text-[#6B4A6C]">Works-AI</span>
                        </h1>
                    </div>

                    {/* Bottom Text */}
                    <div className="mb-10">

                        <p className="text-[#6B4A6C] text-sm tracking-[4px] mb-4 font-semibold">
                            BEGIN YOUR JOURNEY
                        </p>

                        <h2 className="text-4xl lg:text-5xl font-bold leading-tight max-w-lg text-[#1F1220]">
                            Build better habits. Create your own rhythm.
                        </h2>

                        <p className="mt-5 max-w-md leading-7 text-[#3E2A40]">
                            A fresh start begins with one small step.
                            Create your account and make space for the things that matter.
                        </p>

                        {/* Dots */}
                        <div className="flex gap-2 mt-8">
                            <div className="w-8 h-1.5 bg-[#6B4A6C] rounded-full"></div>
                            <div className="w-2 h-1.5 bg-[#6B4A6C]/30 rounded-full"></div>
                            <div className="w-2 h-1.5 bg-[#6B4A6C]/30 rounded-full"></div>
                            <div className="w-2 h-1.5 bg-[#6B4A6C]/30 rounded-full"></div>
                        </div>

                    </div>
                </div>
            </div>

            {/* RIGHT SIDE: soft light lilac */}
            <div className="relative w-full md:w-1/2 min-h-screen flex items-center justify-center px-6 py-10 bg-gradient-to-b from-[#F7F1F6] to-[#E3D1E1] overflow-hidden">

                <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#C89BC0]/30 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#8A5F88]/20 blur-3xl" />

                <Card className="relative w-full max-w-md gap-6 rounded-3xl border border-white/80 bg-white/75 py-8 shadow-2xl shadow-[#6B4A6C]/15 backdrop-blur-xl">

                    {/* HEADER */}
                    <CardHeader className="space-y-3">

                        {/* Mobile Logo */}
                        <div className="md:hidden mb-3 flex items-center gap-2.5">
                            <img src="/logo.png" alt="" className="h-9 w-9 object-contain" />
                            <h1 className="text-2xl font-bold text-[#1F1220]">
                                Pulse<span className="text-[#6B4A6C]">Works-AI</span>
                            </h1>
                        </div>

                        <CardTitle className="text-3xl font-bold text-[#1F1220]">
                            Create an account
                        </CardTitle>

                        <CardDescription className="text-[#7D557A] text-sm">
                            Create your employee account to see and complete your assigned tasks
                        </CardDescription>

                    </CardHeader>

                    {/* FORM */}
                    <CardContent>
                        <form id="register-form" onSubmit={handleSubmit} noValidate>
                            <div className="flex flex-col gap-5">

                                {serverError && (
                                    <div className="rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]">
                                        {serverError}
                                        {/already exists/i.test(serverError) && (
                                            <>
                                                {" "}
                                                <Link to="/login" className="font-semibold underline">Sign in instead</Link>
                                            </>
                                        )}
                                    </div>
                                )}

                                {/* FULL NAME */}
                                <div className="grid gap-2">
                                    <Label htmlFor="fullname" className="text-[#1F1220]">Full Name</Label>
                                    <Input
                                        id="fullname"
                                        type="text"
                                        autoComplete="name"
                                        placeholder="Enter your full name"
                                        value={fullName}
                                        onChange={(e) => setFullName(e.target.value)}
                                        className={inputClass}
                                    />
                                    {errors.fullName && <p className={errCls}>{errors.fullName}</p>}
                                </div>

                                {/* EMAIL */}
                                <div className="grid gap-2">
                                    <Label htmlFor="email" className="text-[#1F1220]">Email</Label>
                                    <Input
                                        id="email"
                                        type="email"
                                        autoComplete="email"
                                        placeholder="m@example.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className={inputClass}
                                    />
                                    {errors.email && <p className={errCls}>{errors.email}</p>}
                                </div>

                                {/* PASSWORD */}
                                <PasswordField
                                    id="password"
                                    label="Password"
                                    placeholder="Create a password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    error={errors.password}
                                >
                                    {password.length > 0 && <PasswordChecklist password={password} who={{ name: fullName, email }} />}
                                </PasswordField>

                                {/* CONFIRM PASSWORD */}
                                <PasswordField
                                    id="confirmPassword"
                                    label="Confirm Password"
                                    placeholder="Re-enter your password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    error={errors.confirmPassword}
                                />

                                {/* TERMS */}
                                <div className="grid gap-1">
                                    <div className="flex items-start gap-2">
                                        <input
                                            type="checkbox"
                                            id="terms"
                                            checked={terms}
                                            onChange={(e) => setTerms(e.target.checked)}
                                            className="mt-1 h-4 w-4 accent-[#6B4A6C]"
                                        />
                                        <Label htmlFor="terms" className="text-sm font-normal leading-5 text-[#7D557A]">
                                            I agree to the Terms of Service and Privacy Policy
                                        </Label>
                                    </div>
                                    {errors.terms && <p className={errCls}>{errors.terms}</p>}
                                </div>

                            </div>
                        </form>
                    </CardContent>

                    {/* FOOTER (bg-transparent removes the grey panel) */}
                    <CardFooter className="flex-col gap-3 border-0 bg-transparent">

                        {/* SUBMIT (linked to the form above) */}
                        <Button
                            type="submit"
                            form="register-form"
                            disabled={submitting}
                            className="h-12 w-full rounded-xl bg-[#2B1A2D] font-medium text-[#F7F1F6] shadow-lg shadow-[#2B1A2D]/20 transition duration-300 hover:bg-[#6B4A6C] disabled:opacity-60"
                        >
                            {submitting ? "Creating account..." : "Create Account"} <ArrowRight size={17} />
                        </Button>

                        {/* DIVIDER */}
                        <div className="my-2 flex w-full items-center gap-4">
                            <div className="h-px flex-1 bg-[#D8C2D6]"></div>
                            <span className="text-sm text-[#7D557A]">or</span>
                            <div className="h-px flex-1 bg-[#D8C2D6]"></div>
                        </div>

                        {/* GOOGLE */}
                        <Button
                            type="button"
                            variant="outline"
                            className="h-12 w-full rounded-xl border-[#D8C2D6] bg-white text-[#1F1220] transition hover:bg-[#F1E4EF] hover:text-[#1F1220]"
                        >
                            <span className="text-lg font-bold text-[#8A5F88]">G</span>
                            Sign up with Google
                        </Button>

                        {/* LOGIN LINK */}
                        <p className="mt-4 text-sm text-[#7D557A]">
                            Already have an account?{" "}
                            <Link
                                to="/login"
                                onClick={(e) => {
                                    if (onLogin) {
                                        e.preventDefault()
                                        onLogin()
                                    }
                                }}
                                className="cursor-pointer font-semibold text-[#6B4A6C] hover:text-[#1F1220] hover:underline"
                            >
                                Sign in
                            </Link>
                        </p>

                    </CardFooter>

                </Card>
            </div>
        </div>
    );
}
