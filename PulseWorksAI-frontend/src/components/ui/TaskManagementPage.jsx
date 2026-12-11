import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import {
    LayoutDashboard, ListChecks, ClipboardPlus, Users, LogOut, Menu, ChevronLeft,
    Search, Plus, Eye, Pencil, Trash2, X, AlertCircle, CheckCircle2, Inbox,
    FileText, ExternalLink, RefreshCw, Sparkles, CalendarClock
} from "lucide-react"
import { Button } from "@/components/ui/button"
import ChatWidget from "@/components/ui/ChatWidget"

/*
  TASK MANAGEMENT (admin)

  Backend routes used:
    GET    /api/tasks        -> list all tasks (each task carries `report` once the employee submits it)
    GET    /api/tasks/:id    -> View
    DELETE /api/tasks/:id    -> Delete
  Edit opens the Task Form at  /taskform?edit=<task id>

  Final reports uploaded by employees show up here:
    - REPORT column in the table
    - "Final report" section in the View modal
    - "Reports in" summary card + report filter
  The list refreshes when you come back to the tab, every 30 seconds, and with the Refresh button.

  This page navigates by itself (react-router), so App.jsx needs no changes.
  Optional props still override the defaults:
    onNavigate(id), onEdit(id), onLogout()
*/

const API_URL = import.meta.env.VITE_API_URL || "https://pulseworks-ai-finalproject.onrender.com/api"
const STATUSES = ["Pending", "Accepted", "In Progress", "Completed"]
const PRIORITIES = ["Low", "Medium", "High"]
const REFRESH_MS = 30000

// where each sidebar id goes (matches the routes in App.jsx)
const PATHS = {
    dashboard: "/dashboard",
    tasks: "/task-management",
    create: "/taskform",
    meetings: "/meetings",
    teams: "/teams",
    employeeDashboard: "/employee-dashboard",
    employee: "/employee",
    login: "/login",
}

const PRIORITY_STYLE = {
    High: "bg-[#B83A7A]/15 text-[#B83A7A]",
    Medium: "bg-[#8A5F88]/15 text-[#6B4A6C]",
    Low: "bg-[#C89BC0]/30 text-[#7D557A]",
}
const STATUS_DOT = {
    "Pending": "bg-[#C89BC0]",
    "Accepted": "bg-[#3B82A0]",
    "In Progress": "bg-[#8A5F88]",
    "Completed": "bg-[#2B1A2D]",
}

const nav = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["tasks", "Task management", ListChecks],
    ["create", "Create task", ClipboardPlus],
    ["teams", "Teams", Users],
    ["meetings", "Meetings", CalendarClock],
]

/* ---------- helpers ---------- */
const pad = (n) => String(n).padStart(2, "0")
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayNum = (key) => {
    const [y, m, d] = key.split("-").map(Number)
    return Date.UTC(y, m - 1, d) / 86400000
}
const dueKey = (t) => String(t.dueDate).slice(0, 10)
const prettyDate = (t) =>
    new Date(t.dueDate).toLocaleDateString("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" })
const prettyStamp = (iso) =>
    iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-"
const dueLabel = (n) =>
    n < 0 ? `${-n}d overdue` : n === 0 ? "Due today" : n === 1 ? "Due tomorrow" : `Due in ${n}d`
const fileSize = (b) => (!b ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)
const readableSummaryError = (value) => {
    let message = typeof value === "string" ? value : value?.message || value?.error?.message || JSON.stringify(value || "")
    try {
        const parsed = JSON.parse(message)
        message = parsed?.error?.message || parsed?.message || parsed?.error?.details?.[0]?.message || message
    } catch { /* already a plain message */ }
    if (/API key not valid|API_KEY_INVALID|UNAUTHENTICATED/i.test(message)) {
        return "Google rejected the configured Gemini API key. Set a valid GEMINI_API_KEY in backend/uploads/.env, then restart the backend."
    }
    return message || "Could not summarize this report"
}

const getToken = () => {
    try {
        return localStorage.getItem("token") || sessionStorage.getItem("token")
    } catch {
        return null
    }
}
const authHeaders = (extra = {}) => {
    const token = getToken()
    return { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
}

/* ---------- small pieces ---------- */
function StatusPill({ status }) {
    return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium shadow-sm">
            <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />{status}
        </span>
    )
}

function PriorityTag({ priority }) {
    return (
        <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${PRIORITY_STYLE[priority] || ""}`}>{priority}</span>
    )
}

function Modal({ onClose, children }) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
            <div
                className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/70 bg-[#F3EAF1] p-6 shadow-2xl shadow-[#2B1A2D]/30"
                onClick={(e) => e.stopPropagation()}
            >
                <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-[#6B4A6C] hover:bg-white/70"><X size={18} /></button>
                {children}
            </div>
        </div>
    )
}

function Detail({ label, children }) {
    return (
        <div>
            <p className="text-xs font-semibold tracking-wider text-[#7D557A]">{label}</p>
            <div className="mt-1 text-sm text-[#1F1220]">{children}</div>
        </div>
    )
}

/* ---------- page ---------- */
export default function TaskManagementPage({ onNavigate, onEdit, onLogout }) {
    const navigate = useNavigate()
    const [params] = useSearchParams() // /task-management?q=word  (used by the dashboard search box)

    // built-in navigation (props override these if a parent passes them)
    const goTo = onNavigate ?? ((id) => navigate(PATHS[id] || "/dashboard"))
    const handleEdit = onEdit ?? ((id) => navigate(`/taskform?edit=${id}`))
    const handleLogout = onLogout ?? (() => {
        localStorage.clear()
        sessionStorage.clear()
        navigate("/login", { replace: true })
    })

    const [navOpen, setNavOpen] = useState(false)
    const [tasks, setTasks] = useState([])
    const [teams, setTeams] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")

    const [query, setQuery] = useState(params.get("q") || "")
    const [statusFilter, setStatusFilter] = useState("All")
    const [priorityFilter, setPriorityFilter] = useState("All")
    const [reportFilter, setReportFilter] = useState("All")
    const [teamFilter, setTeamFilter] = useState("All")

    const [viewing, setViewing] = useState(null)       // task shown in the View modal
    const [viewLoading, setViewLoading] = useState(false)
    const [summarizingId, setSummarizingId] = useState(null)
    const [summaryError, setSummaryError] = useState("")
    const [reportQuestion, setReportQuestion] = useState("")
    const [reportChat, setReportChat] = useState([])
    const [reportQuestionBusy, setReportQuestionBusy] = useState(false)
    const [reportQuestionError, setReportQuestionError] = useState("")
    const [deleting, setDeleting] = useState(null)     // task waiting for delete confirmation
    const [deleteBusy, setDeleteBusy] = useState(false)

    const todayNum = dayNum(fmt(new Date()))

    /* READ: load all tasks + teams */
    const loadTasks = async () => {
        setError("")
        try {
            const [res, tRes] = await Promise.all([
                fetch(`${API_URL}/tasks`, { headers: authHeaders() }),
                fetch(`${API_URL}/teams`, { headers: authHeaders() }),
            ])
            if (res.status === 401 || tRes.status === 401) return handleLogout()
            const body = await res.json().catch(() => [])
            const tBody = await tRes.json().catch(() => [])
            if (!res.ok) throw new Error(body.error || "Failed to load tasks")
            setTasks(body)
            if (tRes.ok && Array.isArray(tBody)) setTeams(tBody)
        } catch (e) {
            console.error("Error loading tasks:", e)
            setError(e.message || "Could not load tasks")
        } finally {
            setLoading(false)
        }
    }
    useEffect(() => {
        loadTasks()
        // pick up new employee reports: when the tab regains focus and every 30s
        const onFocus = () => loadTasks()
        window.addEventListener("focus", onFocus)
        const timer = setInterval(loadTasks, REFRESH_MS)
        return () => {
            window.removeEventListener("focus", onFocus)
            clearInterval(timer)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    /* READ ONE: open the View modal (shows the row instantly, then refreshes from the server) */
    const openView = async (task) => {
        setViewing(task)
        setViewLoading(true)
        setReportChat([])
        setReportQuestion("")
        setReportQuestionError("")
        try {
            const res = await fetch(`${API_URL}/tasks/${task._id}`, { headers: authHeaders() })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Failed to load task")
            setViewing(body)
        } catch (e) {
            console.error("Error loading task:", e)
        } finally {
            setViewLoading(false)
        }
    }

    const summarizeReport = async (task, refresh = false) => {
        setViewing(task)
        setSummaryError("")
        setSummarizingId(task._id)
        try {
            const res = await fetch(`${API_URL}/tasks/${task._id}/report/summary`, {
                method: "POST",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ refresh }),
            })
            const body = await res.json().catch(() => ({}))
            // Keep the task view open if this endpoint rejects the request. Show
            // the actual API response instead of clearing the user's whole session.
            if (res.status === 401) throw new Error(body.error || "Your session is no longer valid. Sign in again, then retry.")
            if (res.status === 403) throw new Error(body.error || "Only an admin can summarize reports.")
            if (!res.ok) throw new Error(readableSummaryError(body.error))
            const update = (current) => current._id === task._id ? { ...current, report: { ...current.report, summary: body.summary, summarizedAt: body.summarizedAt } } : current
            setTasks((list) => list.map(update))
            setViewing((current) => update(current || task))
        } catch (e) {
            setSummaryError(e instanceof TypeError ? "Cannot reach the server." : e.message || "Could not summarize this report")
        } finally {
            setSummarizingId(null)
        }
    }

    const askReportQuestion = async (event) => {
        event.preventDefault()
        const question = reportQuestion.trim()
        if (!viewing?.report?.url || !question || reportQuestionBusy) return
        setReportQuestionBusy(true)
        setReportQuestionError("")
        try {
            const res = await fetch(`${API_URL}/tasks/${viewing._id}/report/ask`, {
                method: "POST",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({
                    question,
                    history: reportChat.slice(-6).map(({ role, content }) => ({ role, content })),
                }),
            })
            const body = await res.json().catch(() => ({}))
            if (res.status === 401) throw new Error(body.error || "Your session is no longer valid. Sign in again, then retry.")
            if (!res.ok) throw new Error(body.error || "Could not answer from this report")
            setReportChat((current) => [
                ...current,
                { role: "user", content: question },
                { role: "assistant", content: body.answer, sources: body.sources || [] },
            ])
            setReportQuestion("")
        } catch (e) {
            setReportQuestionError(e instanceof TypeError ? "Cannot reach the server." : e.message || "Could not answer from this report")
        } finally {
            setReportQuestionBusy(false)
        }
    }

    /* DELETE */
    const confirmDelete = async () => {
        if (!deleting) return
        setDeleteBusy(true)
        setError("")
        try {
            const res = await fetch(`${API_URL}/tasks/${deleting._id}`, {
                method: "DELETE",
                headers: authHeaders(),
            })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Failed to delete task")
            setTasks((list) => list.filter((t) => t._id !== deleting._id))
            setNotice(`“${deleting.title}” deleted.`)
            setDeleting(null)
        } catch (e) {
            console.error("Error deleting task:", e)
            setError(e.message || "Could not delete the task")
            setDeleting(null)
        } finally {
            setDeleteBusy(false)
        }
    }

    // hide the success message after a few seconds
    useEffect(() => {
        if (!notice) return
        const t = setTimeout(() => setNotice(""), 3500)
        return () => clearTimeout(t)
    }, [notice])

    /* derived */
    const counts = useMemo(() => ({
        Total: tasks.length,
        Pending: tasks.filter((t) => t.status === "Pending").length,
        Accepted: tasks.filter((t) => t.status === "Accepted").length,
        "In Progress": tasks.filter((t) => t.status === "In Progress").length,
        Completed: tasks.filter((t) => t.status === "Completed").length,
        "Reports in": tasks.filter((t) => t.report?.url).length,
    }), [tasks])

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase()
        return tasks.filter((t) => {
            if (statusFilter !== "All" && t.status !== statusFilter) return false
            if (priorityFilter !== "All" && t.priority !== priorityFilter) return false
            if (reportFilter === "Submitted" && !t.report?.url) return false
            if (reportFilter === "Not submitted" && t.report?.url) return false
            if (teamFilter === "None" && t.team) return false
            if (teamFilter !== "All" && teamFilter !== "None" && String(t.team?._id || "") !== teamFilter) return false
            if (!q) return true
            return (
                t.title.toLowerCase().includes(q) ||
                (t.description || "").toLowerCase().includes(q) ||
                (t.assignedEmployee || "").toLowerCase().includes(q) ||
                (t.team?.name || "").toLowerCase().includes(q) ||
                (t.project?.name || "").toLowerCase().includes(q)
            )
        })
    }, [tasks, query, statusFilter, priorityFilter, reportFilter, teamFilter])

    const go = (id) => { goTo(id); setNavOpen(false) }
    const daysLeft = (t) => dayNum(dueKey(t)) - todayNum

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
                        <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === "tasks" ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}>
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

                {/* HEADER */}
                <div className="mb-5 flex flex-wrap items-center gap-3">
                    <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button>
                    <div>
                        <h1 className="text-3xl font-semibold">Task Management</h1>
                        <p className="text-sm text-[#6B4A6C]">View, edit and manage every task in one place</p>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                        <Button onClick={loadTasks} variant="outline" aria-label="Refresh" className="h-12 rounded-full border-[#D8C2D6] bg-white px-4 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                            <RefreshCw size={16} /> Refresh
                        </Button>
                        <Button onClick={() => go("create")} className="h-12 rounded-full bg-[#2B1A2D] px-6 font-semibold text-[#F7F1F6] shadow-lg shadow-[#2B1A2D]/20 hover:bg-[#6B4A6C]">
                            <Plus size={18} /> New Task
                        </Button>
                    </div>
                </div>

                {/* BANNERS */}
                {notice && (
                    <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#2B1A2D] px-4 py-3 text-sm text-[#EFE4EC]">
                        <CheckCircle2 size={18} className="text-[#C89BC0]" /> {notice}
                    </div>
                )}
                {error && (
                    <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]">
                        <AlertCircle size={18} className="shrink-0" /> {error}
                        <button onClick={loadTasks} className="ml-auto font-semibold underline">Retry</button>
                    </div>
                )}

                {/* SUMMARY */}
                <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
                    {Object.entries(counts).map(([label, n]) => (
                        <div key={label} className="rounded-2xl border border-white/70 bg-[#F3EAF1]/90 px-5 py-4 shadow-lg shadow-[#6B4A6C]/10">
                            <p className="text-xs font-medium text-[#7D557A]">{label === "Total" ? "Total tasks" : label}</p>
                            <p className="text-3xl font-semibold">{n}</p>
                        </div>
                    ))}
                </div>

                {/* TABLE CARD */}
                <div className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-5 shadow-xl shadow-[#6B4A6C]/10">

                    {/* TOOLBAR */}
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative min-w-[220px] flex-1">
                            <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7D557A]" />
                            <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search by title, description or employee…"
                                className="h-11 w-full rounded-full border border-[#D8C2D6] bg-white pl-11 pr-4 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"
                            />
                        </div>
                        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-11 rounded-full border border-[#D8C2D6] bg-white px-4 text-sm outline-none focus:ring-2 focus:ring-[#C89BC0]/50">
                            <option value="All">All statuses</option>
                            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="h-11 rounded-full border border-[#D8C2D6] bg-white px-4 text-sm outline-none focus:ring-2 focus:ring-[#C89BC0]/50">
                            <option value="All">All priorities</option>
                            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                        </select>
                        <select value={reportFilter} onChange={(e) => setReportFilter(e.target.value)} className="h-11 rounded-full border border-[#D8C2D6] bg-white px-4 text-sm outline-none focus:ring-2 focus:ring-[#C89BC0]/50">
                            <option value="All">All reports</option>
                            <option value="Submitted">Report submitted</option>
                            <option value="Not submitted">No report yet</option>
                        </select>
                        <select aria-label="Filter by team" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="h-11 rounded-full border border-[#D8C2D6] bg-white px-4 text-sm outline-none focus:ring-2 focus:ring-[#C89BC0]/50">
                            <option value="All">All teams</option>
                            <option value="None">Individual (no team)</option>
                            {teams.map((tm) => <option key={tm._id} value={tm._id}>{tm.name}</option>)}
                        </select>
                    </div>

                    {/* TABLE */}
                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[1060px] border-separate border-spacing-y-2 text-left text-sm">
                            <thead>
                                <tr className="text-xs font-semibold tracking-wider text-[#7D557A]">
                                    <th className="px-4 pb-1">TASK</th>
                                    <th className="px-4 pb-1">ASSIGNED TO</th>
                                    <th className="px-4 pb-1">TEAM</th>
                                    <th className="px-4 pb-1">PROJECT</th>
                                    <th className="px-4 pb-1">PRIORITY</th>
                                    <th className="px-4 pb-1">DUE DATE</th>
                                    <th className="px-4 pb-1">STATUS</th>
                                    <th className="px-4 pb-1">FINAL REPORT</th>
                                    <th className="px-4 pb-1 text-right">ACTIONS</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading && (
                                    <tr><td colSpan={9} className="py-12 text-center text-[#7D557A]">Loading tasks…</td></tr>
                                )}

                                {!loading && visible.length === 0 && (
                                    <tr>
                                        <td colSpan={9} className="py-12 text-center">
                                            <Inbox size={34} className="mx-auto text-[#C89BC0]" />
                                            <p className="mt-2 font-semibold">{tasks.length === 0 ? "No tasks yet" : "No tasks match your filters"}</p>
                                            <p className="text-xs text-[#7D557A]">
                                                {tasks.length === 0 ? "Create your first task to see it here." : "Try a different search or filter."}
                                            </p>
                                            {tasks.length === 0 && (
                                                <Button onClick={() => go("create")} className="mt-4 h-10 rounded-full bg-[#2B1A2D] px-5 text-[#F7F1F6] hover:bg-[#6B4A6C]">
                                                    <Plus size={16} /> Create task
                                                </Button>
                                            )}
                                        </td>
                                    </tr>
                                )}

                                {!loading && visible.map((t) => {
                                    const n = daysLeft(t)
                                    const late = n < 0 && t.status !== "Completed"
                                    return (
                                        <tr key={t._id} className="bg-white/80 transition hover:bg-white">
                                            <td className="max-w-[260px] rounded-l-2xl px-4 py-3">
                                                <p className={`truncate font-semibold ${t.status === "Completed" ? "text-[#7D557A] line-through" : ""}`}>{t.title}</p>
                                                <p className="truncate text-xs text-[#7D557A]">{t.description}</p>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="flex items-center gap-2">
                                                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2B1A2D] text-xs font-semibold text-[#EFE4EC]">
                                                        {(t.assignedEmployee || "?")[0].toUpperCase()}
                                                    </span>
                                                    {t.assignedEmployee}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                {t.team?.name ? (
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3D1E1] px-3 py-1 text-xs font-medium text-[#2B1A2D]">
                                                        <Users size={12} /> {t.team.name}
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-[#7D557A]">—</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                {t.project?.name ? <span className="inline-flex items-center rounded-full bg-[#F1E4EF] px-3 py-1 text-xs font-medium text-[#6B4A6C]">{t.project.name}</span> : <span className="text-xs text-[#7D557A]">—</span>}
                                            </td>
                                            <td className="px-4 py-3"><PriorityTag priority={t.priority} /></td>
                                            <td className="px-4 py-3">
                                                <p>{prettyDate(t)}</p>
                                                {t.status !== "Completed" && (
                                                    <p className={`text-xs ${late ? "font-semibold text-[#B83A7A]" : "text-[#7D557A]"}`}>{dueLabel(n)}</p>
                                                )}
                                            </td>
                                            <td className="px-4 py-3"><StatusPill status={t.status} /></td>
                                            <td className="px-4 py-3">
                                                {t.report?.url ? (
                                                    <div className="flex flex-col items-start gap-1.5">
                                                        <a
                                                            href={t.report.url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            title={t.report.originalName}
                                                            className="inline-flex max-w-[170px] items-center gap-1.5 rounded-full bg-[#2B1A2D] px-3 py-1 text-xs font-medium text-[#EFE4EC] transition hover:bg-[#6B4A6C]"
                                                        >
                                                            <FileText size={13} className="shrink-0 text-[#C89BC0]" />
                                                            <span className="truncate">Submitted</span>
                                                            <ExternalLink size={12} className="shrink-0 opacity-70" />
                                                        </a>
                                                        <button type="button" disabled={summarizingId === t._id} onClick={() => t.report.summary ? openView(t) : summarizeReport(t)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B4A6C] hover:underline disabled:opacity-60" title={t.report.summary ? "View AI report summary" : "Summarize final report with AI"}>
                                                            <Sparkles size={12} />{t.report.summary ? "View summary" : summarizingId === t._id ? "Summarizing…" : "Summarize"}
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-[#7D557A]">Not submitted</span>
                                                )}
                                            </td>
                                            <td className="rounded-r-2xl px-4 py-3">
                                                <div className="flex justify-end gap-1.5">
                                                    <button onClick={() => openView(t)} title="View" aria-label="View task" className="rounded-xl p-2 text-[#6B4A6C] transition hover:bg-[#E3D1E1]"><Eye size={18} /></button>
                                                    <button onClick={() => handleEdit(t._id)} title="Edit" aria-label="Edit task" className="rounded-xl p-2 text-[#6B4A6C] transition hover:bg-[#E3D1E1]"><Pencil size={18} /></button>
                                                    <button onClick={() => setDeleting(t)} title="Delete" aria-label="Delete task" className="rounded-xl p-2 text-[#B83A7A] transition hover:bg-[#B83A7A]/10"><Trash2 size={18} /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>

                    {!loading && visible.length > 0 && (
                        <p className="mt-3 text-xs text-[#7D557A]">Showing {visible.length} of {tasks.length} tasks</p>
                    )}
                </div>
            </main>

            {/* VIEW MODAL */}
            {viewing && (
                <Modal onClose={() => setViewing(null)}>
                    <p className="text-xs font-semibold tracking-[3px] text-[#6B4A6C]">TASK DETAILS</p>
                    <h2 className="mt-2 pr-8 text-2xl font-semibold">{viewing.title}</h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <PriorityTag priority={viewing.priority} />
                        <StatusPill status={viewing.status} />
                        {viewLoading && <span className="text-xs text-[#7D557A]">refreshing…</span>}
                    </div>

                    <div className="mt-5 grid gap-4">
                        <Detail label="DESCRIPTION"><p className="whitespace-pre-wrap leading-6">{viewing.description}</p></Detail>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Detail label="ASSIGNED TO">{viewing.assignedEmployee}</Detail>
                            <Detail label="TEAM">{viewing.team?.name || "Individual (no team)"}</Detail>
                            <Detail label="PROJECT">{viewing.project?.name || "No project"}</Detail>
                            <Detail label="DUE DATE">{prettyDate(viewing)}</Detail>
                            <Detail label="CREATED">{prettyStamp(viewing.createdAt)}</Detail>
                            <Detail label="LAST UPDATED">{prettyStamp(viewing.updatedAt)}</Detail>
                        </div>
                    </div>

                    {/* FINAL REPORT */}
                    <div className="mt-5 rounded-2xl border border-[#D8C2D6] bg-white p-4">
                        <p className="text-xs font-semibold tracking-wider text-[#7D557A]">FINAL REPORT</p>
                        {viewing.report?.url ? (
                            <>
                                <a href={viewing.report.url} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-3 rounded-xl bg-[#F3EAF1] p-3 transition hover:bg-[#E3D1E1]">
                                    <FileText size={22} className="shrink-0 text-[#6B4A6C]" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold">{viewing.report.originalName}</span>
                                        <span className="block text-xs text-[#7D557A]">{fileSize(viewing.report.size)}</span>
                                    </span>
                                    <ExternalLink size={16} className="shrink-0 text-[#6B4A6C]" />
                                </a>
                                <p className="mt-3 text-xs text-[#7D557A]">
                                    Submitted by {viewing.report.submittedBy || viewing.assignedEmployee} on {prettyStamp(viewing.report.submittedAt)}
                                </p>
                                {viewing.report.note && (
                                    <div className="mt-3">
                                        <p className="text-xs font-semibold tracking-wider text-[#7D557A]">EMPLOYEE NOTE</p>
                                        <p className="mt-1 whitespace-pre-wrap text-sm">{viewing.report.note}</p>
                                    </div>
                                )}
                                <div className="mt-4 rounded-xl bg-[#F3EAF1] p-3">
                                    <div className="flex items-center gap-2"><Sparkles size={15} className="text-[#6B4A6C]" /><p className="text-xs font-semibold tracking-wider text-[#6B4A6C]">AI REPORT SUMMARY</p><Button onClick={() => summarizeReport(viewing, Boolean(viewing.report.summary))} disabled={summarizingId === viewing._id} variant="outline" className="ml-auto h-8 rounded-lg border-[#D8C2D6] bg-white px-3 text-xs text-[#1F1220]">{summarizingId === viewing._id ? "Summarizing…" : viewing.report.summary ? "Regenerate" : "Summarize"}</Button></div>
                                    {summaryError && <p className="mt-2 text-xs text-[#B83A7A]">{summaryError}</p>}
                                    {viewing.report.summary ? <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{viewing.report.summary}</p> : <p className="mt-2 text-xs text-[#7D557A]">Generate a summary of the submitted report for a quick review.</p>}
                                    {viewing.report.summarizedAt && <p className="mt-2 text-[10px] text-[#7D557A]">Last summarized {prettyStamp(viewing.report.summarizedAt)}</p>}
                                </div>
                                {viewing.report.originalName?.toLowerCase().endsWith(".pdf") && (
                                    <div className="mt-4 rounded-xl border border-[#D8C2D6] bg-[#F3EAF1] p-3">
                                        <div className="flex items-center gap-2">
                                            <Sparkles size={15} className="text-[#6B4A6C]" />
                                            <div>
                                                <p className="text-xs font-semibold tracking-wider text-[#6B4A6C]">ASK THIS REPORT</p>
                                                <p className="mt-0.5 text-[10px] text-[#7D557A]">Answers use relevant passages retrieved from this PDF.</p>
                                            </div>
                                        </div>
                                        {reportChat.length > 0 && (
                                            <div aria-live="polite" className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
                                                {reportChat.map((message, index) => (
                                                    <div key={`${index}-${message.role}`} className={`rounded-xl px-3 py-2 text-sm ${message.role === "user" ? "ml-5 bg-white text-[#1F1220]" : "mr-3 bg-[#E8D6E6] text-[#2B1A2D]"}`}>
                                                        <p className="whitespace-pre-wrap leading-5">{message.content}</p>
                                                        {message.sources?.length > 0 && <p className="mt-1 text-[10px] font-medium text-[#6B4A6C]">Sources: {message.sources.map((source) => `Page ${source.page}`).join(", ")}</p>}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                        {reportQuestionError && <p role="alert" className="mt-2 text-xs text-[#B83A7A]">{reportQuestionError}</p>}
                                        <form onSubmit={askReportQuestion} className="mt-3 flex gap-2">
                                            <input
                                                value={reportQuestion}
                                                onChange={(event) => setReportQuestion(event.target.value)}
                                                maxLength={500}
                                                placeholder="Ask a question about this report…"
                                                aria-label="Ask a question about the submitted report"
                                                className="h-10 min-w-0 flex-1 rounded-xl border border-[#D8C2D6] bg-white px-3 text-sm outline-none focus:border-[#8A5F88]"
                                            />
                                            <Button type="submit" disabled={reportQuestionBusy || !reportQuestion.trim()} className="h-10 rounded-xl bg-[#2B1A2D] px-4 text-xs text-[#F7F1F6] hover:bg-[#6B4A6C] disabled:opacity-60">
                                                {reportQuestionBusy ? "Thinking…" : "Ask"}
                                            </Button>
                                        </form>
                                    </div>
                                )}
                            </>
                        ) : (
                            <p className="mt-2 text-sm text-[#7D557A]">The employee hasn't submitted a final report yet.</p>
                        )}
                    </div>

                    <div className="mt-6 flex gap-3">
                        <Button onClick={() => { const id = viewing._id; setViewing(null); handleEdit(id) }} className="h-11 flex-1 rounded-xl bg-[#2B1A2D] text-[#F7F1F6] hover:bg-[#6B4A6C]">
                            <Pencil size={16} /> Edit
                        </Button>
                        <Button variant="outline" onClick={() => setViewing(null)} className="h-11 rounded-xl border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                            Close
                        </Button>
                    </div>
                </Modal>
            )}

            {/* DELETE CONFIRM MODAL */}
            {deleting && (
                <Modal onClose={() => !deleteBusy && setDeleting(null)}>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#B83A7A]/15 text-[#B83A7A]"><Trash2 size={22} /></span>
                    <h2 className="mt-4 text-xl font-semibold">Delete this task?</h2>
                    <p className="mt-2 text-sm leading-6 text-[#6B4A6C]">
                        “{deleting.title}” will be permanently removed{deleting.report?.url ? ", along with its submitted report" : ""}. This can't be undone.
                    </p>
                    <div className="mt-6 flex gap-3">
                        <Button onClick={confirmDelete} disabled={deleteBusy} className="h-11 flex-1 rounded-xl bg-[#B83A7A] text-white hover:bg-[#9E2F67] disabled:opacity-60">
                            {deleteBusy ? "Deleting..." : "Yes, delete"}
                        </Button>
                        <Button variant="outline" onClick={() => setDeleting(null)} disabled={deleteBusy} className="h-11 rounded-xl border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                            Cancel
                        </Button>
                    </div>
                </Modal>
            )}

            <ChatWidget />
        </div>
    )
}
