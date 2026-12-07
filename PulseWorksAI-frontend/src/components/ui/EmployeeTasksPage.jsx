import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
    LayoutDashboard, ClipboardList, LogOut, Menu, ChevronLeft, X, AlertCircle,
    CheckCircle2, Inbox, UploadCloud, FileText, CalendarDays, RefreshCw,
    ExternalLink, User, Users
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

const STATUSES = ["Pending", "In Progress", "Completed"]
const MAX_MB = 10
const ALLOWED_EXT = [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".png", ".jpg", ".jpeg", ".zip"]

const PATHS = {
    dashboard: "/employee-dashboard",
    tasks: "/employee-tasks",
    login: "/login",
}

const nav = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["tasks", "My tasks", ClipboardList],
]

const PRIORITY_STYLE = {
    High: "bg-[#B83A7A]/15 text-[#B83A7A]",
    Medium: "bg-[#8A5F88]/15 text-[#6B4A6C]",
    Low: "bg-[#C89BC0]/30 text-[#7D557A]",
}
const STATUS_DOT = {
    "Pending": "bg-[#C89BC0]",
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

    const [selected, setSelected] = useState(null)   // task open in the details modal
    const [file, setFile] = useState(null)
    const [note, setNote] = useState("")
    const [uploading, setUploading] = useState(false)
    const [uploadError, setUploadError] = useState("")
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

    /* derived */
    const counts = useMemo(() => ({
        All: tasks.length,
        Pending: tasks.filter((t) => t.status === "Pending").length,
        "In Progress": tasks.filter((t) => t.status === "In Progress").length,
        Completed: tasks.filter((t) => t.status === "Completed").length,
    }), [tasks])

    const visible = useMemo(
        () => tasks.filter((t) => filter === "All" || t.status === filter),
        [tasks, filter]
    )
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

                {/* FILTER TABS */}
                <div className="mb-4 flex flex-wrap gap-2">
                    {["All", ...STATUSES].map((s) => (
                        <button key={s} onClick={() => setFilter(s)} className={`rounded-full px-4 py-2 text-sm font-medium transition ${filter === s ? "bg-[#2B1A2D] text-[#F7F1F6]" : "border border-white/70 bg-white/70 text-[#6B4A6C] hover:bg-white"}`}>
                            {s} <span className="ml-1 opacity-70">{counts[s]}</span>
                        </button>
                    ))}
                </div>

                {/* CARDS */}
                {loading && <p className="py-16 text-center text-[#7D557A]">Loading your tasks…</p>}

                {!loading && visible.length === 0 && (
                    <div className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 py-14 text-center shadow-xl shadow-[#6B4A6C]/10">
                        <Inbox size={36} className="mx-auto text-[#C89BC0]" />
                        <p className="mt-2 font-semibold">{tasks.length === 0 ? "No tasks assigned to you yet" : "No tasks in this view"}</p>
                        <p className="text-xs text-[#7D557A]">
                            {tasks.length === 0 ? "When the admin assigns you a task, it will show up here." : "Try another filter."}
                        </p>
                    </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {!loading && visible.map((t) => {
                        const n = daysLeft(t)
                        const late = n < 0 && t.status !== "Completed"
                        return (
                            <button key={t._id} onClick={() => openTask(t)} className="flex flex-col rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-5 text-left shadow-lg shadow-[#6B4A6C]/10 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-xl">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <PriorityTag priority={t.priority} />
                                        {t.team?.name && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E3D1E1] px-2.5 py-1 text-[11px] font-medium text-[#2B1A2D]">
                                                <Users size={11} /> {t.team.name}
                                            </span>
                                        )}
                                    </div>
                                    <StatusPill status={t.status} />
                                </div>
                                <h3 className={`mt-3 text-lg font-semibold ${t.status === "Completed" ? "text-[#7D557A]" : ""}`}>{t.title}</h3>
                                <p className="mt-1 line-clamp-2 text-sm text-[#6B4A6C]">{t.description}</p>
                                <div className="mt-4 flex items-center gap-2 text-xs text-[#7D557A]">
                                    <CalendarDays size={14} /> {prettyDate(t)}
                                    {t.status !== "Completed" && (
                                        <span className={late ? "font-semibold text-[#B83A7A]" : ""}>· {dueLabel(n)}</span>
                                    )}
                                </div>
                                <div className={`mt-4 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${t.report?.url ? "bg-[#2B1A2D] text-[#EFE4EC]" : "bg-white text-[#7D557A]"}`}>
                                    {t.report?.url ? (<><CheckCircle2 size={14} className="text-[#C89BC0]" /> Report submitted</>) : (<><UploadCloud size={14} /> Final report not submitted</>)}
                                </div>
                            </button>
                        )
                    })}
                </div>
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

                    {/* UPLOAD */}
                    <div className="mt-6">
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
                    </div>

                    <div className="mt-5 flex gap-3">
                        <Button onClick={submitReport} disabled={!file || uploading} className="h-11 flex-1 rounded-xl bg-[#2B1A2D] text-[#F7F1F6] hover:bg-[#6B4A6C] disabled:opacity-50">
                            <UploadCloud size={16} /> {uploading ? "Uploading…" : selected.report?.url ? "Replace report" : "Submit report"}
                        </Button>
                        <Button variant="outline" onClick={closeTask} disabled={uploading} className="h-11 rounded-xl border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                            Close
                        </Button>
                    </div>
                    <p className="mt-3 text-xs text-[#7D557A]">Submitting a report marks this task as Completed.</p>
                </Modal>
            )}

            <ChatWidget />
        </div>
    )
}
