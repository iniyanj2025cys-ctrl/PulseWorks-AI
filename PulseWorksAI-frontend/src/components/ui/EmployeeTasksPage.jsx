import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
    LayoutDashboard, ClipboardList, LogOut, Menu, ChevronLeft, X, AlertCircle,
    CheckCircle2, Inbox, UploadCloud, FileText, CalendarDays, RefreshCw,
    ExternalLink, User, Users, FolderKanban, Search, Eye
} from "lucide-react"
import { Button } from "@/components/ui/button"
import ChatWidget from "@/components/ui/ChatWidget"
import { API_URL, authHeaders, clearSession, getUser } from "@/lib/auth"

/*
  EMPLOYEE – ASSIGNED TASKS

  Backend routes used:
    GET  /api/tasks                     -> tasks assigned to the logged-in employee
    POST /api/tasks/:id/report          -> multipart: report (file), note

  Opened from the employee dashboard sidebar ("My tasks"). Employees land on
  /employee-dashboard first after login (auth.js homeFor).
  Add this route in App.jsx:
    <Route path="/employee-tasks" element={<ProtectedRoute roles={["employee"]}><EmployeeTasksPage /></ProtectedRoute>} />

  Who is the employee?
    The logged-in user (JWT session saved by the login page). The server
    only returns / accepts this employee's own tasks.
*/

const STATUSES = ["Pending", "Accepted", "In Progress", "Completed"]
const MAX_MB = 10
const ALLOWED_EXT = [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".png", ".jpg", ".jpeg", ".zip"]

const PATHS = {
    dashboard: "/employee-dashboard",
    tasks: "/employee-tasks",
    teams: "/employee-teams",
    projects: "/employee-projects",
    meetings: "/meetings",
    login: "/login",
}

const nav = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["tasks", "My tasks", ClipboardList],
    ["teams", "Team space", Users],
    ["meetings", "Meetings", CalendarDays],
    ["projects", "Project ideas", FolderKanban],
]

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
const extOf = (name) => (name.lastIndexOf(".") >= 0 ? name.slice(name.lastIndexOf(".")).toLowerCase() : "")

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
                className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/70 bg-[#F3EAF1] p-6 shadow-2xl shadow-[#2B1A2D]/30"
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
export default function EmployeeTasksPage() {
    const navigate = useNavigate()

    const [navOpen, setNavOpen] = useState(false)
    const name = getUser()?.name || ""

    const [tasks, setTasks] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")
    const [filter, setFilter] = useState("All")
    const [query, setQuery] = useState("")
    const [priorityFilter, setPriorityFilter] = useState("All")
    const [reportFilter, setReportFilter] = useState("All")

    const [selected, setSelected] = useState(null)   // task open in the details modal
    const [file, setFile] = useState(null)
    const [note, setNote] = useState("")
    const [uploading, setUploading] = useState(false)
    const [uploadError, setUploadError] = useState("")
    const [statusError, setStatusError] = useState("")
    const [changingStatus, setChangingStatus] = useState(false)
    const [dragOver, setDragOver] = useState(false)
    const inputRef = useRef(null)

    const todayNum = dayNum(fmt(new Date()))

    const goTo = (id) => { navigate(PATHS[id] || PATHS.tasks); setNavOpen(false) }
    const handleLogout = () => {
        clearSession()
        navigate(PATHS.login, { replace: true })
    }
    /* READ: tasks assigned to this employee */
    const loadTasks = async () => {
        if (!name) return
        setError("")
        try {
            const res = await fetch(`${API_URL}/tasks`, { headers: authHeaders() })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => [])
            if (!res.ok) throw new Error(body.error || "Failed to load tasks")
            setTasks(body)
        } catch (e) {
            console.error("Error loading tasks:", e)
            setError(e.message || "Could not load your tasks")
        } finally {
            setLoading(false)
        }
    }
    useEffect(() => {
        if (!name) { handleLogout(); return }
        setLoading(true)
        loadTasks()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [name])

    // hide the success message after a few seconds
    useEffect(() => {
        if (!notice) return
        const t = setTimeout(() => setNotice(""), 4000)
        return () => clearTimeout(t)
    }, [notice])

    /* modal helpers */
    const openTask = (t) => {
        setSelected(t)
        setFile(null)
        setNote("")
        setUploadError("")
    }
    const closeTask = () => {
        if (uploading) return
        setSelected(null)
    }

    const pickFile = (f) => {
        setUploadError("")
        if (!f) return
        if (!ALLOWED_EXT.includes(extOf(f.name))) {
            setFile(null)
            return setUploadError(`File type ${extOf(f.name) || "(none)"} is not allowed. Use: ${ALLOWED_EXT.join(" ")}`)
        }
        if (f.size > MAX_MB * 1024 * 1024) {
            setFile(null)
            return setUploadError(`File is too large. Maximum size is ${MAX_MB} MB.`)
        }
        setFile(f)
    }

    /* SUBMIT the final report */
    const submitReport = async () => {
        if (!file || !selected) return
        setUploading(true)
        setUploadError("")
        try {
            const fd = new FormData()
            fd.append("report", file)           // field name must be "report"
            fd.append("note", note.trim())

            const res = await fetch(`${API_URL}/tasks/${selected._id}/report`, {
                method: "POST",
                headers: authHeaders(),         // do NOT set Content-Type; the browser adds the boundary
                body: fd,
            })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Upload failed")

            setTasks((list) => list.map((t) => (t._id === body._id ? body : t)))
            setSelected(body)
            setFile(null)
            setNote("")
            setNotice(`Final report submitted for “${body.title}”.`)
        } catch (e) {
            console.error("Error submitting report:", e)
            setUploadError(e.message || "Could not submit the report")
        } finally {
            setUploading(false)
        }
    }

    const changeStatus = async (status) => {
        if (!selected || selected.canUpdateStatus === false || changingStatus || selected.status === "Completed") return
        const original = selected
        setStatusError("")
        setChangingStatus(true)
        setSelected({ ...selected, status })
        setTasks((list) => list.map((task) => task._id === selected._id ? { ...task, status } : task))
        try {
            const res = await fetch(`${API_URL}/tasks/${selected._id}/status`, {
                method: "PATCH",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ status }),
            })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not update task status")
            setSelected((current) => current?._id === body._id ? { ...current, ...body } : current)
            setTasks((list) => list.map((task) => task._id === body._id ? { ...task, ...body } : task))
        } catch (e) {
            setSelected(original)
            setTasks((list) => list.map((task) => task._id === original._id ? original : task))
            setStatusError(e.message || "Could not update task status")
        } finally {
            setChangingStatus(false)
        }
    }

    /* derived */
    const counts = useMemo(() => ({
        All: tasks.length,
        Pending: tasks.filter((t) => t.status === "Pending").length,
        Accepted: tasks.filter((t) => t.status === "Accepted").length,
        "In Progress": tasks.filter((t) => t.status === "In Progress").length,
        Completed: tasks.filter((t) => t.status === "Completed").length,
    }), [tasks])

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase()
        return tasks.filter((task) => {
            if (filter !== "All" && task.status !== filter) return false
            if (priorityFilter !== "All" && task.priority !== priorityFilter) return false
            if (reportFilter === "Submitted" && !task.report?.url) return false
            if (reportFilter === "Not submitted" && task.report?.url) return false
            if (!q) return true
            return task.title.toLowerCase().includes(q)
                || (task.description || "").toLowerCase().includes(q)
                || (task.assignedEmployee || "").toLowerCase().includes(q)
                || (task.team?.name || "").toLowerCase().includes(q)
                || (task.project?.name || "").toLowerCase().includes(q)
        })
    }, [tasks, filter, query, priorityFilter, reportFilter])
    const daysLeft = (t) => dayNum(dueKey(t)) - todayNum

    const bg = { backgroundImage: "url(/background2.jpg), linear-gradient(180deg,#E6DCEF,#C7B3DC)" }

    // no session -> back to login (ProtectedRoute normally catches this first)
    if (!name) return null

    return (
        <div className="flex min-h-screen gap-3 bg-cover bg-fixed bg-center p-3 text-[#1F1220]" style={bg}>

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
                        <button key={id} onClick={() => goTo(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === "tasks" ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}>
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
                        <h1 className="text-3xl font-semibold">My Assigned Tasks</h1>
                        <p className="flex items-center gap-1.5 text-sm text-[#6B4A6C]">
                            <User size={14} /> {name}
                        </p>
                    </div>
                    <Button onClick={loadTasks} variant="outline" className="ml-auto h-11 rounded-full border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                        <RefreshCw size={16} /> Refresh
                    </Button>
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

                {/* SEARCH AND FILTERS */}
                <section className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-4 shadow-xl shadow-[#6B4A6C]/10">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative min-w-[220px] flex-1">
                            <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7D557A]" />
                            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by title, description, or team…" className="h-11 w-full rounded-full border border-[#D8C2D6] bg-white pl-11 pr-4 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50" />
                        </div>
                        <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-11 rounded-full border border-[#D8C2D6] bg-white px-4 text-sm outline-none focus:ring-2 focus:ring-[#C89BC0]/50">
                            <option value="All">All statuses ({counts.All})</option>{STATUSES.map((status) => <option key={status} value={status}>{status} ({counts[status]})</option>)}
                        </select>
                        <select aria-label="Filter by priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="h-11 rounded-full border border-[#D8C2D6] bg-white px-4 text-sm outline-none focus:ring-2 focus:ring-[#C89BC0]/50"><option value="All">All priorities</option>{["High", "Medium", "Low"].map((priority) => <option key={priority}>{priority}</option>)}</select>
                        <select aria-label="Filter by report" value={reportFilter} onChange={(e) => setReportFilter(e.target.value)} className="h-11 rounded-full border border-[#D8C2D6] bg-white px-4 text-sm outline-none focus:ring-2 focus:ring-[#C89BC0]/50"><option value="All">All reports</option><option value="Submitted">Report submitted</option><option value="Not submitted">No report yet</option></select>
                    </div>
                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[980px] border-separate border-spacing-y-2 text-left text-sm">
                            <thead><tr className="text-xs font-semibold tracking-wider text-[#7D557A]"><th className="px-4 pb-1">TASK</th><th className="px-4 pb-1">ASSIGNED TO</th><th className="px-4 pb-1">TEAM / PROJECT</th><th className="px-4 pb-1">PRIORITY</th><th className="px-4 pb-1">DUE DATE</th><th className="px-4 pb-1">STATUS</th><th className="px-4 pb-1">FINAL REPORT</th><th className="px-4 pb-1 text-right">ACTIONS</th></tr></thead>
                            <tbody>
                                {loading && <tr><td colSpan={8} className="py-12 text-center text-[#7D557A]">Loading tasks…</td></tr>}
                                {!loading && visible.length === 0 && <tr><td colSpan={8} className="py-12 text-center"><Inbox size={34} className="mx-auto text-[#C89BC0]" /><p className="mt-2 font-semibold">{tasks.length === 0 ? "No tasks assigned to you yet" : "No tasks match your filters"}</p><p className="text-xs text-[#7D557A]">{tasks.length === 0 ? "When the admin assigns you a task, it will show up here." : "Try another search or filter."}</p></td></tr>}
                                {!loading && visible.map((task) => {
                                    const days = daysLeft(task)
                                    const late = days < 0 && task.status !== "Completed"
                                    return <tr key={task._id} className="bg-white/80 transition hover:bg-white">
                                        <td className="max-w-[280px] rounded-l-2xl px-4 py-3"><p className={`truncate font-semibold ${task.status === "Completed" ? "text-[#7D557A] line-through" : ""}`}>{task.title}</p><p className="truncate text-xs text-[#7D557A]">{task.description}</p></td>
                                        <td className="px-4 py-3"><span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2B1A2D] text-xs font-semibold text-[#EFE4EC]">{(task.assignedEmployee || "?")[0].toUpperCase()}</span>{task.assignedEmployee}{task.canUpdateStatus === false && <span className="text-[10px] text-[#7D557A]">(teammate)</span>}</span></td>
                                        <td className="px-4 py-3"><span className="block">{task.team?.name || "—"}</span>{task.project?.name && <span className="text-xs text-[#7D557A]">{task.project.name}</span>}</td>
                                        <td className="px-4 py-3"><PriorityTag priority={task.priority} /></td>
                                        <td className="px-4 py-3"><p>{prettyDate(task)}</p>{task.status !== "Completed" && <p className={`text-xs ${late ? "font-semibold text-[#B83A7A]" : "text-[#7D557A]"}`}>{dueLabel(days)}</p>}</td>
                                        <td className="px-4 py-3"><StatusPill status={task.status} /></td>
                                        <td className="px-4 py-3">{task.report?.url ? <a href={task.report.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 rounded-full bg-[#2B1A2D] px-3 py-1 text-xs font-medium text-[#EFE4EC]"><FileText size={13} />Submitted<ExternalLink size={11} /></a> : <span className="text-xs text-[#7D557A]">Not submitted</span>}</td>
                                        <td className="rounded-r-2xl px-4 py-3 text-right"><button type="button" onClick={() => openTask(task)} title="View task details" aria-label={`View ${task.title}`} className="rounded-xl p-2 text-[#6B4A6C] transition hover:bg-[#E3D1E1]"><Eye size={18} /></button></td>
                                    </tr>
                                })}
                            </tbody>
                        </table>
                    </div>
                    {!loading && visible.length > 0 && <p className="mt-2 text-xs text-[#7D557A]">Showing {visible.length} of {tasks.length} tasks</p>}
                </section>
            </main>

            {/* TASK DETAILS + REPORT MODAL */}
            {selected && (
                <Modal onClose={closeTask}>
                    <p className="text-xs font-semibold tracking-[3px] text-[#6B4A6C]">TASK DETAILS</p>
                    <h2 className="mt-2 pr-8 text-2xl font-semibold">{selected.title}</h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <PriorityTag priority={selected.priority} />
                        <StatusPill status={selected.status} />
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white/80 p-3">
                        <span className="text-sm font-medium">Task status</span>
                        {selected.canUpdateStatus !== false ? <select aria-label="Task status" value={selected.status} disabled={changingStatus || selected.status === "Completed"} onChange={(e) => changeStatus(e.target.value)} className="h-10 rounded-xl border border-[#D8C2D6] bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#C89BC0]/50 disabled:opacity-60">{STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}</select> : <span className="text-sm text-[#6B4A6C]">Read only · assigned to {selected.assignedEmployee}</span>}
                        {changingStatus && <span className="text-xs text-[#7D557A]">Saving…</span>}
                        {statusError && <span className="text-xs text-[#B83A7A]">{statusError}</span>}
                    </div>

                    <div className="mt-5 grid gap-4">
                        <Detail label="DESCRIPTION"><p className="whitespace-pre-wrap leading-6">{selected.description}</p></Detail>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Detail label="ASSIGNED TO">{selected.assignedEmployee}</Detail>
                            <Detail label="TEAM">{selected.team?.name || "Individual"}</Detail>
                            <Detail label="DUE DATE">{prettyDate(selected)}</Detail>
                            <Detail label="CREATED">{prettyStamp(selected.createdAt)}</Detail>
                            <Detail label="LAST UPDATED">{prettyStamp(selected.updatedAt)}</Detail>
                        </div>
                    </div>

                    {/* SUBMITTED REPORT */}
                    {selected.report?.url && (
                        <div className="mt-6 rounded-2xl border border-[#D8C2D6] bg-white p-4">
                            <p className="text-xs font-semibold tracking-wider text-[#7D557A]">SUBMITTED FINAL REPORT</p>
                            <a href={selected.report.url} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-3 rounded-xl bg-[#F3EAF1] p-3 transition hover:bg-[#E3D1E1]">
                                <FileText size={22} className="shrink-0 text-[#6B4A6C]" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-semibold">{selected.report.originalName}</span>
                                    <span className="block text-xs text-[#7D557A]">{fileSize(selected.report.size)} · {prettyStamp(selected.report.submittedAt)}</span>
                                </span>
                                <ExternalLink size={16} className="shrink-0 text-[#6B4A6C]" />
                            </a>
                            {selected.report.note && <p className="mt-3 whitespace-pre-wrap text-sm text-[#1F1220]">{selected.report.note}</p>}
                        </div>
                    )}

                    {/* FINAL REPORT: team reports are submitted by the team leader */}
                    {selected.canSubmitReport !== false ? <div className="mt-6">
                        <p className="text-xs font-semibold tracking-wider text-[#7D557A]">
                            {selected.report?.url ? "REPLACE FINAL REPORT" : "SUBMIT FINAL REPORT"}
                        </p>

                        <div
                            onClick={() => inputRef.current?.click()}
                            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={(e) => { e.preventDefault(); setDragOver(false); pickFile(e.dataTransfer.files?.[0]) }}
                            className={`mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-7 text-center transition ${dragOver ? "border-[#8A5F88] bg-white" : "border-[#D8C2D6] bg-white/60 hover:bg-white"}`}
                        >
                            <UploadCloud size={28} className="text-[#8A5F88]" />
                            {file ? (
                                <>
                                    <p className="mt-2 max-w-full truncate text-sm font-semibold">{file.name}</p>
                                    <p className="text-xs text-[#7D557A]">{fileSize(file.size)} · click to change</p>
                                </>
                            ) : (
                                <>
                                    <p className="mt-2 text-sm font-semibold">Click to choose a file or drag it here</p>
                                    <p className="text-xs text-[#7D557A]">PDF, Word, Excel, PowerPoint, images, ZIP · max {MAX_MB} MB</p>
                                </>
                            )}
                            <input
                                ref={inputRef}
                                type="file"
                                accept={ALLOWED_EXT.join(",")}
                                className="hidden"
                                onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = "" }}
                            />
                        </div>

                        <textarea
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            maxLength={500}
                            rows={3}
                            placeholder="Add a short note for the admin (optional)…"
                            className="mt-3 w-full resize-none rounded-2xl border border-[#D8C2D6] bg-white p-3 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"
                        />

                        {uploadError && (
                            <p className="mt-2 flex items-start gap-2 text-sm text-[#B83A7A]"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {uploadError}</p>
                        )}
                    </div> : <div className="mt-6 rounded-2xl border border-[#D8C2D6] bg-white p-4"><p className="text-sm font-semibold">Final report submission is handled by the team leader</p><p className="mt-1 text-xs text-[#7D557A]">{selected.team?.leader?.name ? `${selected.team.leader.name} will submit the team’s final report.` : "Your team leader will submit the team’s final report."}</p></div>}

                    <div className="mt-5 flex gap-3">
                        {selected.canSubmitReport !== false && <Button onClick={submitReport} disabled={!file || uploading} className="h-11 flex-1 rounded-xl bg-[#2B1A2D] text-[#F7F1F6] hover:bg-[#6B4A6C] disabled:opacity-50">
                            <UploadCloud size={16} /> {uploading ? "Uploading…" : selected.report?.url ? "Replace report" : "Submit report"}
                        </Button>}
                        <Button variant="outline" onClick={closeTask} disabled={uploading} className="h-11 rounded-xl border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                            Close
                        </Button>
                    </div>
                    {selected.canSubmitReport !== false && <p className="mt-3 text-xs text-[#7D557A]">Submitting a report marks this task as Completed.</p>}
                </Modal>
            )}

            <ChatWidget />
        </div>
    )
}
