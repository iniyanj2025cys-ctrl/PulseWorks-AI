import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import {
    LayoutDashboard, ListChecks, ClipboardPlus, Users, LogOut, Menu, ChevronLeft,
    AlertCircle, CheckCircle2, User
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { API_URL, authHeaders, clearSession } from "@/lib/auth"

/*
  CREATE / EDIT TASK (admin)

  Backend routes used:
    GET  /api/employees     -> people to assign to
    GET  /api/teams         -> teams to assign to
    GET  /api/tasks/:id     -> only when editing (/taskform?edit=<id>)
    POST /api/tasks         -> one employee: { ..., assignedEmployeeId }
                               a team:       { ..., teamId, memberIds? }  (each member gets their OWN copy)
    PUT  /api/tasks/:id     -> edit one task (can be re-assigned to another employee)

  Route in App.jsx (use this page for /taskform):
    <Route path="/taskform" element={<ProtectedRoute roles={["admin"]}><TaskFormPage /></ProtectedRoute>} />
*/

const PRIORITIES = ["Low", "Medium", "High"]
const STATUSES = ["Pending", "In Progress", "Completed"]

const PATHS = {
    dashboard: "/dashboard",
    tasks: "/task-management",
    create: "/taskform",
    teams: "/teams",
    employees: "/employee",
    login: "/login",
}

const nav = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["tasks", "Task management", ListChecks],
    ["create", "Create task", ClipboardPlus],
    ["teams", "Teams", Users],
]

const blank = { title: "", description: "", priority: "Medium", status: "Pending", dueDate: "" }

const inputCls = "h-11 w-full rounded-xl border border-[#D8C2D6] bg-white px-3 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"
const errCls = "text-xs font-medium text-[#B83A7A]"

function Field({ label, error, children, hint }) {
    return (
        <div className="grid gap-2">
            <label className="text-sm font-medium">{label}</label>
            {children}
            {hint && !error && <p className="text-xs text-[#7D557A]">{hint}</p>}
            {error && <p className={errCls}>{error}</p>}
        </div>
    )
}

/* ---------- page ---------- */
export default function TaskFormPage({ onLogout }) {
    const navigate = useNavigate()
    const [params] = useSearchParams()
    const editId = params.get("edit")

    const handleLogout = onLogout ?? (() => {
        clearSession()
        navigate(PATHS.login, { replace: true })
    })

    const [navOpen, setNavOpen] = useState(false)
    const [employees, setEmployees] = useState([])
    const [teams, setTeams] = useState([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState("")

    const [form, setForm] = useState(blank)
    const [mode, setMode] = useState("employee")        // "employee" | "team"
    const [employeeId, setEmployeeId] = useState("")
    const [teamId, setTeamId] = useState("")
    const [pickMembers, setPickMembers] = useState(false) // false = all members of the team
    const [memberIds, setMemberIds] = useState([])
    const [editingTeam, setEditingTeam] = useState("")   // team name of the task being edited, if any

    const [errors, setErrors] = useState({})
    const [serverError, setServerError] = useState("")
    const [submitting, setSubmitting] = useState(false)
    const [done, setDone] = useState(null)               // success message

    /* load employees, teams (and the task when editing) */
    useEffect(() => {
        let cancelled = false
        const run = async () => {
            try {
                const calls = [
                    fetch(`${API_URL}/employees`, { headers: authHeaders() }),
                    fetch(`${API_URL}/teams`, { headers: authHeaders() }),
                ]
                if (editId) calls.push(fetch(`${API_URL}/tasks/${editId}`, { headers: authHeaders() }))
                const responses = await Promise.all(calls)
                if (responses.some((r) => r.status === 401)) return handleLogout()

                const [eBody, tBody, taskBody] = await Promise.all(responses.map((r) => r.json().catch(() => ({}))))
                if (!responses[0].ok) throw new Error(eBody.error || "Failed to load employees")
                if (!responses[1].ok) throw new Error(tBody.error || "Failed to load teams")
                if (editId && !responses[2].ok) throw new Error(taskBody.error || "Failed to load the task")
                if (cancelled) return

                setEmployees(eBody)
                setTeams(tBody)
                if (editId) {
                    setForm({
                        title: taskBody.title,
                        description: taskBody.description,
                        priority: taskBody.priority,
                        status: taskBody.status,
                        dueDate: String(taskBody.dueDate).slice(0, 10),
                    })
                    const match =
                        eBody.find((e) => e._id === taskBody.assignedEmployeeId) ||
                        eBody.find((e) => e.name.trim().toLowerCase() === String(taskBody.assignedEmployee).trim().toLowerCase())
                    setEmployeeId(match ? match._id : "")
                    setEditingTeam(taskBody.team?.name || "")
                }
            } catch (e) {
                console.error("Error loading form data:", e)
                if (!cancelled) setLoadError(e instanceof TypeError ? "Cannot reach the server. Is the backend running?" : e.message)
            } finally {
                if (!cancelled) setLoading(false)
            }
        }
        run()
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editId])

    const selectedTeam = useMemo(() => teams.find((t) => t._id === teamId), [teams, teamId])
    const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))

    const chooseTeam = (id) => {
        setTeamId(id)
        setPickMembers(false)
        setMemberIds([])
    }
    const toggleMember = (id) =>
        setMemberIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))

    /* validation + submit */
    const validate = () => {
        const e = {}
        if (form.title.trim().length < 3) e.title = "Title must be at least 3 characters"
        if (!form.description.trim()) e.description = "Description is required"
        if (form.description.length > 300) e.description = "Description can be at most 300 characters"
        if (!form.dueDate) e.dueDate = "Pick a due date"
        if (mode === "employee" && !employeeId) e.assignee = "Choose who should do this task"
        if (mode === "team") {
            if (!teamId) e.assignee = "Choose a team"
            else if (selectedTeam && selectedTeam.members.length === 0) e.assignee = "This team has no members yet"
            else if (pickMembers && memberIds.length === 0) e.assignee = "Tick at least one team member"
        }
        return e
    }

    const submit = async (ev) => {
        ev.preventDefault()
        setServerError("")
        setDone(null)
        const e = validate()
        setErrors(e)
        if (Object.keys(e).length > 0) return

        const payload = {
            title: form.title.trim(),
            description: form.description.trim(),
            priority: form.priority,
            status: form.status,
            dueDate: form.dueDate,
        }
        if (mode === "employee") payload.assignedEmployeeId = employeeId
        else {
            payload.teamId = teamId
            if (pickMembers) payload.memberIds = memberIds
        }

        setSubmitting(true)
        try {
            const res = await fetch(editId ? `${API_URL}/tasks/${editId}` : `${API_URL}/tasks`, {
                method: editId ? "PUT" : "POST",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify(payload),
            })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not save the task")

            if (editId) {
                setDone("Task updated.")
            } else if (body.created !== undefined) {
                setDone(`Task created for ${body.created} ${body.created === 1 ? "member" : "members"} of ${body.team.name}. Each one was notified.`)
            } else {
                const who = employees.find((x) => x._id === employeeId)?.name || "the employee"
                setDone(`Task created for ${who}. They were notified.`)
            }
            if (!editId) {
                setForm(blank)
                setEmployeeId("")
                setTeamId("")
                setPickMembers(false)
                setMemberIds([])
                setErrors({})
            }
        } catch (err) {
            console.error("Error saving task:", err)
            setServerError(err instanceof TypeError ? "Cannot reach the server. Is the backend running?" : err.message || "Could not save the task")
        } finally {
            setSubmitting(false)
        }
    }

    const go = (id) => { navigate(PATHS[id] || PATHS.dashboard); setNavOpen(false) }

    return (
        <div className="flex min-h-screen gap-3 bg-cover bg-fixed bg-center p-3 text-[#1F1220]" style={{ backgroundImage: "url(/background2.jpg), linear-gradient(180deg,#E6DCEF,#C7B3DC)" }}>

            {navOpen && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setNavOpen(false)} />}

            {/* SIDEBAR */}
            <aside className={`fixed left-3 top-3 z-40 flex h-[calc(100vh-1.5rem)] flex-col rounded-3xl border border-white/10 bg-[#120A13]/95 p-3 text-[#EFE4EC] backdrop-blur-xl transition-all duration-300 md:sticky ${navOpen ? "w-60 translate-x-0" : "w-[72px] -translate-x-[120%] md:translate-x-0"}`}>
                <div className={`flex items-center ${navOpen ? "justify-between" : "justify-center"}`}>
                    {navOpen ? (
                        <>
                            <span className="flex items-center gap-2 pl-1">
                                <img src="/logo.png" alt="" className="h-9 w-9 object-contain" />
                                <span className="font-bold">Pulse<span className="text-[#C89BC0]">Works-AI</span></span>
                            </span>
                            <button onClick={() => setNavOpen(false)} aria-label="Close menu" className="rounded-xl p-2 text-[#B898B6] hover:bg-white/10"><ChevronLeft size={18} /></button>
                        </>
                    ) : (
                        <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl p-2.5 hover:bg-white/10"><Menu size={20} /></button>
                    )}
                </div>
                <nav className="mt-8 flex flex-col gap-2">
                    {nav.map(([id, label, Icon]) => (
                        <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === "create" ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}>
                            <Icon size={20} className="shrink-0" />{navOpen && label}
                        </button>
                    ))}
                </nav>
                <button onClick={handleLogout} title="Log out" className={`mt-auto flex items-center gap-3 rounded-2xl p-3 text-sm font-medium text-[#EFE4EC]/70 transition hover:bg-white/10 ${navOpen ? "" : "justify-center"}`}>
                    <LogOut size={20} className="shrink-0" />{navOpen && "Log out"}
                </button>
            </aside>

            {/* MAIN */}
            <main className="min-w-0 flex-1 px-1 py-1 sm:px-3">
                <div className="mb-5 flex items-center gap-3">
                    <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button>
                    <div>
                        <h1 className="text-3xl font-semibold">{editId ? "Edit task" : "Create task"}</h1>
                        <p className="text-sm text-[#6B4A6C]">{editId ? "Change the details or re-assign the task" : "Assign it to one employee or to a whole team"}</p>
                    </div>
                </div>

                {loadError && (
                    <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]">
                        <AlertCircle size={18} className="shrink-0" /> {loadError}
                    </div>
                )}

                {loading ? (
                    <p className="py-16 text-center text-[#7D557A]">Loading…</p>
                ) : (
                    <form onSubmit={submit} noValidate className="mx-auto max-w-2xl rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-6 shadow-xl shadow-[#6B4A6C]/10">

                        {done && (
                            <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl bg-[#2B1A2D] px-4 py-3 text-sm text-[#EFE4EC]">
                                <CheckCircle2 size={18} className="text-[#C89BC0]" /> {done}
                                <button type="button" onClick={() => navigate(PATHS.tasks)} className="ml-auto font-semibold underline">View tasks</button>
                            </div>
                        )}
                        {serverError && (
                            <div className="mb-5 flex items-start gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]">
                                <AlertCircle size={18} className="mt-0.5 shrink-0" /> {serverError}
                            </div>
                        )}

                        <div className="grid gap-5">
                            <Field label="Title" error={errors.title}>
                                <input id="task-title" value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="What needs to be done?" className={inputCls} />
                            </Field>

                            <Field label="Description" error={errors.description} hint={`${form.description.length}/300`}>
                                <textarea id="task-desc" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={300} placeholder="Add a few details" className={`${inputCls} h-auto resize-none py-2`} />
                            </Field>

                            {/* ASSIGN TO */}
                            <div className="grid gap-2">
                                <span className="text-sm font-medium">Assign to</span>

                                {editId ? (
                                    <p className="text-xs text-[#7D557A]">
                                        {editingTeam ? `This task belongs to team “${editingTeam}”. ` : ""}Pick another employee to re-assign it.
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-2 gap-2">
                                        {[["employee", "One employee", User], ["team", "A team", Users]].map(([id, label, Icon]) => (
                                            <button
                                                key={id}
                                                type="button"
                                                onClick={() => { setMode(id); setErrors((e) => ({ ...e, assignee: undefined })) }}
                                                aria-pressed={mode === id}
                                                className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition ${mode === id ? "border-[#2B1A2D] bg-[#2B1A2D] text-[#EFE4EC]" : "border-[#D8C2D6] bg-white text-[#6B4A6C] hover:bg-[#F1E4EF]"}`}
                                            >
                                                <Icon size={16} /> {label}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {mode === "employee" && (
                                    <select aria-label="Employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={inputCls}>
                                        <option value="">Choose an employee…</option>
                                        {employees.map((e) => <option key={e._id} value={e._id}>{e.name} ({e.email})</option>)}
                                    </select>
                                )}

                                {mode === "team" && !editId && (
                                    <>
                                        <select aria-label="Team" value={teamId} onChange={(e) => chooseTeam(e.target.value)} className={inputCls}>
                                            <option value="">Choose a team…</option>
                                            {teams.map((t) => <option key={t._id} value={t._id}>{t.name} ({t.members.length} members)</option>)}
                                        </select>
                                        {teams.length === 0 && (
                                            <p className="text-xs text-[#7D557A]">No teams yet. <button type="button" onClick={() => navigate(PATHS.teams)} className="font-semibold underline">Create a team</button> first.</p>
                                        )}

                                        {selectedTeam && selectedTeam.members.length > 0 && (
                                            <div className="rounded-2xl border border-[#D8C2D6] bg-white/70 p-3">
                                                <label className="flex cursor-pointer items-center gap-2 text-sm">
                                                    <input type="radio" name="who" checked={!pickMembers} onChange={() => setPickMembers(false)} className="accent-[#6B4A6C]" />
                                                    All members ({selectedTeam.members.length})
                                                </label>
                                                <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-sm">
                                                    <input type="radio" name="who" checked={pickMembers} onChange={() => setPickMembers(true)} className="accent-[#6B4A6C]" />
                                                    Pick members
                                                </label>

                                                {pickMembers && (
                                                    <div className="mt-2 grid max-h-44 gap-1 overflow-y-auto">
                                                        {selectedTeam.members.map((m) => (
                                                            <label key={m._id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[#F3EAF1]">
                                                                <input type="checkbox" checked={memberIds.includes(m._id)} onChange={() => toggleMember(m._id)} className="h-4 w-4 accent-[#6B4A6C]" />
                                                                {m.name}
                                                            </label>
                                                        ))}
                                                    </div>
                                                )}
                                                <p className="mt-2 text-xs text-[#7D557A]">Every chosen member gets their own copy, with their own status and final report.</p>
                                            </div>
                                        )}
                                    </>
                                )}
                                {errors.assignee && <p className={errCls}>{errors.assignee}</p>}
                            </div>

                            <div className="grid gap-5 sm:grid-cols-3">
                                <Field label="Priority">
                                    <select aria-label="Priority" value={form.priority} onChange={(e) => set("priority", e.target.value)} className={inputCls}>
                                        {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
                                    </select>
                                </Field>
                                <Field label="Status">
                                    <select aria-label="Status" value={form.status} onChange={(e) => set("status", e.target.value)} className={inputCls}>
                                        {STATUSES.map((s) => <option key={s}>{s}</option>)}
                                    </select>
                                </Field>
                                <Field label="Due date" error={errors.dueDate}>
                                    <input aria-label="Due date" type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} className={inputCls} />
                                </Field>
                            </div>
                        </div>

                        <div className="mt-6 flex gap-3">
                            <Button type="submit" disabled={submitting} className="h-12 flex-1 rounded-xl bg-[#2B1A2D] font-semibold text-[#F7F1F6] hover:bg-[#6B4A6C] disabled:opacity-60">
                                {submitting ? "Saving…" : editId ? "Save changes" : mode === "team" ? "Create team task" : "Create task"}
                            </Button>
                            <Button type="button" variant="outline" onClick={() => navigate(PATHS.tasks)} className="h-12 rounded-xl border-[#D8C2D6] bg-white px-6 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                                {editId ? "Back" : "Cancel"}
                            </Button>
                        </div>
                    </form>
                )}
            </main>
        </div>
    )
}
