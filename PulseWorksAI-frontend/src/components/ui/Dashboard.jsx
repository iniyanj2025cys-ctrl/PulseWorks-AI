import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import {
    LayoutDashboard, ListChecks, ClipboardPlus, Users, LogOut, Menu, ChevronLeft, ChevronRight,
    Bell, Flag, AlertCircle, CalendarClock, Hourglass, ArrowUpRight, Search, FileText,
    ExternalLink, RefreshCw, Inbox, Video, Sparkles, Trophy
} from "lucide-react"
import { API_URL, authHeaders, clearSession, getUser } from "@/lib/auth"
import ChatWidget from "@/components/ui/ChatWidget"

/*
  ADMIN DASHBOARD  (live data)

  Backend route used:
    GET /api/tasks   -> every task (each task carries `report` once an employee submits it)

  Everything on this page is calculated from that list:
    stat cards, status donut, deadlines, week timeline (with who each task is assigned to) and the
    "Final reports" card (reports uploaded by employees).
  It refreshes when you come back to the tab, every 30 seconds, and with the Refresh button.

  Task create / edit / delete live on their own pages:
    /taskform  and  /task-management
  Optional props still override the defaults:  onLogout()
*/

const STATUSES = ["Pending", "Accepted", "In Progress", "Completed"]
const STATUS_COLOR = { "Pending": "#C89BC0", "Accepted": "#3B82A0", "In Progress": "#8A5F88", "Completed": "#2B1A2D" }
const TL_LABEL = { "Pending": "Pending", "Accepted": "Accepted", "In Progress": "Working", "Completed": "Complete" }
const TL_COLOR = { "Pending": "#EFE4EC", "Accepted": "#B7D9E4", "In Progress": "#E58AB4", "Completed": "#C89BC0" }
const REFRESH_MS = 30000

const PATHS = {
    dashboard: "/dashboard",
    tasks: "/task-management",
    create: "/taskform",
    teams: "/teams",
    meetings: "/meetings",
    login: "/login",
}

const nav = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["tasks", "Task management", ListChecks],
    ["create", "Create task", ClipboardPlus],
    ["teams", "Teams", Users],
    ["meetings", "Meetings", Video],
]

/* ---------- helpers ---------- */
const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const addDays = (s, n) => { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return fmt(d) }
const daysLeft = (due, today) => Math.round((new Date(due + "T00:00:00") - new Date(today + "T00:00:00")) / 864e5)
const prettyStamp = (iso) =>
    iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "-"

// API task -> the shape this page works with
const toRow = (t) => ({
    id: t._id,
    title: t.title,
    description: t.description || "",
    assignee: t.assignedEmployee || "?",
    priority: t.priority,
    status: t.status,
    due: String(t.dueDate).slice(0, 10),
    report: t.report && t.report.url ? t.report : null,
})

const card = "rounded-3xl p-5 text-[#1F1220] border border-white/70 shadow-xl shadow-[#6B4A6C]/15"
const inner = "rounded-2xl border border-[#6B4A6C]/10 bg-white/55"

function Avatar({ name, size = 32 }) {
    return (
        <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-full bg-[#2B1A2D] text-xs font-semibold text-[#C89BC0]">
            {(name || "?")[0].toUpperCase()}
        </span>
    )
}

function Chip({ color, children }) {
    return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/75 px-2.5 py-1 text-xs font-medium text-[#2B1A2D]">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />{children}
        </span>
    )
}

function Donut({ data, total }) {
    const r = 40, c = 2 * Math.PI * r
    const offsets = data.map((_, index) =>
        data.slice(0, index).reduce((sum, [, value]) => sum + (total ? (value / total) * c : 0), 0)
    )
    return (
        <div className="relative mx-auto h-44 w-44">
            <svg viewBox="0 0 100 100" className="-rotate-90">
                <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(107,74,108,0.15)" strokeWidth="13" />
                {data.map(([label, n], index) => {
                    const len = total ? (n / total) * c : 0
                    const seg = Math.max(len - 1.5, 0)
                    return <circle key={label} cx="50" cy="50" r={r} fill="none" stroke={STATUS_COLOR[label]} strokeWidth="13" strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-offsets[index]} strokeLinecap="round" />
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-4xl font-bold">{total}</span>
                <span className="text-xs text-[#7D557A]">total tasks</span>
            </div>
        </div>
    )
}

/* Week timeline: day columns, today marker, task bars ending on their due date */
function Timeline({ tasks, today }) {
    const [off, setOff] = useState(0)
    const base = addDays(today, off * 7)
    const start = addDays(base, -new Date(base + "T00:00:00").getDay())
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
    const items = tasks.filter((t) => days.includes(t.due)).sort((a, b) => a.due.localeCompare(b.due))
    const todayCol = days.indexOf(today)
    const month = new Date(start + "T00:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" })
    const time = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })

    return (
        <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">Tasks timeline</h2>
                <div className="flex items-center gap-2 rounded-full border border-[#6B4A6C]/15 bg-white/60 p-1 text-sm">
                    <button onClick={() => setOff(off - 1)} aria-label="Previous week" className="rounded-full p-1.5 hover:bg-white"><ChevronLeft size={16} /></button>
                    <span className="min-w-28 text-center text-xs font-medium">{month}</span>
                    <button onClick={() => setOff(off + 1)} aria-label="Next week" className="rounded-full p-1.5 hover:bg-white"><ChevronRight size={16} /></button>
                </div>
            </div>

            <div className="mt-5 overflow-x-auto">
                <div className="relative min-w-[680px]">
                    <div className="grid grid-cols-7">
                        {days.map((d) => (
                            <div key={d} className={`px-3 pb-2 ${d === today ? "text-[#B83A7A]" : ""}`}>
                                <p className="text-xl font-semibold leading-none">{Number(d.slice(8))}</p>
                                <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-[#7D557A]">{new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" })}</p>
                            </div>
                        ))}
                    </div>

                    <div className="relative pb-1 pt-8">
                        <div className="pointer-events-none absolute inset-0 grid grid-cols-7">
                            {days.map((d) => <div key={d} className={`border-l border-[#6B4A6C]/15 ${d === today ? "bg-[#6B4A6C]/[0.07]" : ""}`} />)}
                        </div>
                        {todayCol >= 0 && (
                            <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-[#B83A7A]" style={{ left: `${((todayCol + 0.5) / 7) * 100}%` }}>
                                <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#B83A7A] px-1.5 py-0.5 text-[10px] font-medium text-white">{time}</span>
                            </div>
                        )}
                        <div className="relative z-10 flex min-h-32 flex-col gap-3">
                            {items.length === 0 && <p className="py-8 text-center text-sm text-[#7D557A]">No tasks due this week.</p>}
                            {items.map((t) => {
                                const col = days.indexOf(t.due)
                                return (
                                    <div key={t.id} className="grid grid-cols-7">
                                        <div
                                            title={`${t.title} · assigned to ${t.assignee} · ${TL_LABEL[t.status]}`}
                                            style={{ gridColumn: `${Math.max(col - 1, 0) + 1} / ${col + 2}` }}
                                            className="mx-1.5 flex min-w-0 flex-col gap-1.5 rounded-xl bg-[#2B1A2D] px-3 py-2 text-[#EFE4EC] shadow-md"
                                        >
                                            <span className="truncate text-xs font-medium">{t.title}</span>
                                            <span className="flex items-center gap-1.5">
                                                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#C89BC0]/25 text-[9px] font-semibold text-[#C89BC0]">{t.assignee[0].toUpperCase()}</span>
                                                <span className="min-w-0 flex-1 truncate text-[11px] text-[#C89BC0]">{t.assignee}</span>
                                                <span className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px]" style={{ background: TL_COLOR[t.status] + "30", color: TL_COLOR[t.status] }}>
                                                    <span className="h-1 w-1 rounded-full" style={{ background: TL_COLOR[t.status] }} />{TL_LABEL[t.status]}
                                                </span>
                                            </span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default function DashboardPage({ onLogout }) {
    const navigate = useNavigate()
    const user = getUser()

    const handleLogout = onLogout ?? (() => {
        clearSession()
        navigate(PATHS.login, { replace: true })
    })

    const [tasks, setTasks] = useState([])
    const [teams, setTeams] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState("")
    const [navOpen, setNavOpen] = useState(false)
    const [query, setQuery] = useState("")
    const [now, setNow] = useState(0)
    const [performance, setPerformance] = useState(null)
    const [performanceLoading, setPerformanceLoading] = useState(false)
    const [performanceError, setPerformanceError] = useState("")

    const today = fmt(new Date())

    useEffect(() => {
        const updateNow = () => setNow(Date.now())
        const initialTimer = setTimeout(updateNow, 0)
        const interval = setInterval(updateNow, 60_000)
        return () => {
            clearTimeout(initialTimer)
            clearInterval(interval)
        }
    }, [])

    /* READ: all tasks + teams */
    const loadTasks = async () => {
        try {
            const [res, tRes] = await Promise.all([
                fetch(`${API_URL}/tasks`, { headers: authHeaders() }),
                fetch(`${API_URL}/teams`, { headers: authHeaders() }),
            ])
            if (res.status === 401 || tRes.status === 401) return handleLogout()
            const body = await res.json().catch(() => [])
            const tBody = await tRes.json().catch(() => [])
            if (!res.ok) throw new Error(body.error || "Failed to load tasks")
            setTasks(body.map(toRow))
            if (tRes.ok && Array.isArray(tBody)) setTeams(tBody)
            setError("")
        } catch (e) {
            console.error("Error loading tasks:", e)
            setError(e instanceof TypeError ? "Cannot reach the server. Is the backend running?" : e.message || "Could not load tasks")
        } finally {
            setLoading(false)
        }
    }

    const loadPerformance = async () => {
        setPerformanceLoading(true)
        setPerformanceError("")
        try {
            const res = await fetch(`${API_URL}/ai/performance`, {
                method: "POST",
                headers: authHeaders(),
            })
            const body = await res.json().catch(() => ({}))
            if (res.status === 401) return handleLogout()
            if (!res.ok) throw new Error(body.error || "Could not generate employee performance insights")
            setPerformance(body)
        } catch (e) {
            setPerformanceError(e instanceof TypeError ? "Cannot reach the server. Check the backend connection." : e.message)
        } finally {
            setPerformanceLoading(false)
        }
    }
    useEffect(() => {
        loadTasks()
        const onFocus = () => loadTasks()
        window.addEventListener("focus", onFocus)
        const timer = setInterval(loadTasks, REFRESH_MS)
        return () => {
            window.removeEventListener("focus", onFocus)
            clearInterval(timer)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    /* derived numbers */
    const open = (t) => t.status !== "Completed"
    const n = tasks.length
    const byStatus = STATUSES.map((s) => [s, tasks.filter((t) => t.status === s).length])

    const stats = [
        ["Priority tasks", tasks.filter((t) => t.priority === "High" && open(t)).length, Flag, "#F3EAF1"],
        ["Overdue tasks", tasks.filter((t) => t.due < today && open(t)).length, AlertCircle, "#E8D6E6"],
        ["Upcoming tasks", tasks.filter((t) => t.due >= today && daysLeft(t.due, today) <= 7 && open(t)).length, CalendarClock, "#DDC4DB"],
        ["Pending tasks", byStatus[0][1], Hourglass, "#CFAECA"],
    ]

    const deadlines = useMemo(
        () => tasks.filter(open).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4),
        [tasks]
    )

    const reports = useMemo(
        () => tasks.filter((t) => t.report).sort((a, b) => new Date(b.report.submittedAt) - new Date(a.report.submittedAt)),
        [tasks]
    )
    const hasNewReport = now > 0 && reports.some((t) => now - new Date(t.report.submittedAt) < 864e5)

    const go = (id) => { navigate(PATHS[id]); setNavOpen(false) }
    const search = (e) => {
        e.preventDefault()
        navigate(`${PATHS.tasks}?q=${encodeURIComponent(query.trim())}`)
    }

    return (
        <div className="flex min-h-screen gap-3 bg-cover bg-fixed bg-center p-3 text-[#1F1220]" style={{ backgroundImage: "url(/background2.jpg), linear-gradient(180deg,#E6DCEF,#C7B3DC)" }}>

            {navOpen && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setNavOpen(false)} />}

            {/* LEFT NAVIGATION: icon rail that opens on click */}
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
                        <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === "dashboard" ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}>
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

                <div className="mb-6 flex items-center gap-3">
                    <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button>
                    <form onSubmit={search} className="relative max-w-sm flex-1">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7D557A]" />
                        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tasks and press Enter..." className="h-11 w-full rounded-full border border-white/70 bg-white/60 pl-10 pr-4 text-sm text-[#1F1220] outline-none placeholder:text-[#7D557A]/70 focus:border-[#8A5F88]" />
                    </form>
                    <div className="ml-auto flex items-center gap-3">
                        <button onClick={() => document.getElementById("final-reports")?.scrollIntoView({ behavior: "smooth" })} aria-label="Notifications" title={hasNewReport ? "New final report in the last 24h" : "No new reports"} className="relative rounded-full border border-white/70 bg-white/60 p-2.5">
                            <Bell size={17} />
                            {hasNewReport && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#E58AB4]" />}
                        </button>
                        <div className="flex items-center gap-2.5 rounded-full border border-white/70 bg-white/60 py-1.5 pl-1.5 pr-4">
                            <Avatar name={user?.name || "Admin"} />
                            <span className="hidden text-sm font-medium sm:block">
                                {user?.name || "Admin"}
                                <span className="block text-[11px] font-normal capitalize text-[#7D557A]">{user?.role || "admin"}</span>
                            </span>
                        </div>
                    </div>
                </div>

                <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-semibold">Workspace Overview</h1>
                        <p className="text-sm text-[#6B4A6C]">Task statistics by status and priority</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={loadTasks} aria-label="Refresh" className="flex h-11 items-center gap-2 rounded-full border border-[#D8C2D6] bg-white px-5 text-sm font-medium text-[#1F1220] transition hover:bg-[#F1E4EF]">
                            <RefreshCw size={16} /> Refresh
                        </button>
                        <Link to={PATHS.create} className="flex h-11 items-center rounded-full bg-[#2B1A2D] px-7 font-semibold text-[#F7F1F6] hover:bg-[#6B4A6C]">New Task</Link>
                    </div>
                </div>

                {error && (
                    <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]">
                        <AlertCircle size={18} className="shrink-0" /> {error}
                        <button onClick={loadTasks} className="ml-auto font-semibold underline">Retry</button>
                    </div>
                )}

                {loading && <p className="py-16 text-center text-[#7D557A]">Loading dashboard…</p>}

                {!loading && n === 0 && !error && (
                    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-white/70 bg-[#F3EAF1]/90 px-5 py-4 text-sm text-[#6B4A6C]">
                        <Inbox size={20} className="text-[#C89BC0]" /> No tasks yet. Create your first task and it will show up here.
                    </div>
                )}

                {!loading && (
                    <div className="grid gap-3 lg:grid-cols-12">

                        {/* stat cards, each a different light shade */}
                        <div className="grid grid-cols-2 gap-3 lg:col-span-5">
                            {stats.map(([label, value, Icon, bg]) => (
                                <div key={label} className={card} style={{ background: bg }}>
                                    <div className="flex items-center justify-between">
                                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#C89BC0]"><Icon size={18} /></span>
                                        <ArrowUpRight size={15} className="text-[#7D557A]" />
                                    </div>
                                    <p className="mt-4 text-xs text-[#7D557A]">{label}</p>
                                    <p className="mt-1 text-3xl font-semibold">{value}<span className="text-lg text-[#7D557A]">/{n}</span></p>
                                </div>
                            ))}
                        </div>

                        <div className={`${card} bg-[#EFE4EC] lg:col-span-4`}>
                            <h2 className="font-semibold">Task progress</h2>
                            <div className="mt-3"><Donut data={byStatus} total={n} /></div>
                            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
                                {byStatus.map(([s, c]) => <span key={s} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[s] }} />{s} <b>{c}</b></span>)}
                            </div>
                        </div>

                        <div className={`${card} bg-[#E8D6E6] lg:col-span-3`}>
                            <div className="flex items-center justify-between">
                                <h2 className="font-semibold">Deadlines</h2>
                                <button onClick={() => go("tasks")} className="text-xs font-medium text-[#6B4A6C] hover:underline">View all</button>
                            </div>
                            <div className="mt-4 flex flex-col gap-2.5">
                                {deadlines.length === 0 && <p className="py-6 text-center text-sm text-[#7D557A]">Nothing pending. 🎉</p>}
                                {deadlines.map((t) => {
                                    const d = daysLeft(t.due, today)
                                    return (
                                        <div key={t.id} className={`${inner} flex items-center gap-3 p-3`}>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-medium">{t.title}</p>
                                                <p className={`text-xs ${d < 0 ? "font-medium text-[#B83A7A]" : "text-[#7D557A]"}`}>{d < 0 ? `${-d}d overdue` : d === 0 ? "Due today" : `Due in ${d}d`}</p>
                                            </div>
                                            <Chip color={STATUS_COLOR[t.status]}>{t.status === "In Progress" ? "Active" : "Pending"}</Chip>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        {/* timeline */}
                        <div className={`${card} bg-[#F3EAF1] lg:col-span-9`}><Timeline tasks={tasks} today={today} /></div>

                        {/* final reports submitted by employees */}
                        <div id="final-reports" className={`${card} bg-[#DDC4DB] lg:col-span-3`}>
                            <div className="flex items-center justify-between">
                                <h2 className="font-semibold">Final reports</h2>
                                <span className="rounded-full bg-[#2B1A2D] px-2.5 py-0.5 text-xs font-medium text-[#C89BC0]">{reports.length}/{n}</span>
                            </div>
                            <div className="mt-4 flex flex-col gap-2.5">
                                {reports.length === 0 && <p className="py-6 text-center text-sm text-[#7D557A]">No reports submitted yet.</p>}
                                {reports.slice(0, 4).map((t) => (
                                    <a key={t.id} href={t.report.url} target="_blank" rel="noreferrer" title={t.report.originalName} className={`${inner} flex items-center gap-3 p-3 transition hover:bg-white/80`}>
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#C89BC0]"><FileText size={16} /></span>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium">{t.title}</p>
                                            <p className="truncate text-xs text-[#7D557A]">{t.report.submittedBy || t.assignee} · {prettyStamp(t.report.submittedAt)}</p>
                                        </div>
                                        <ExternalLink size={14} className="shrink-0 text-[#6B4A6C]" />
                                    </a>
                                ))}
                                {reports.length > 4 && (
                                    <button onClick={() => go("tasks")} className="text-center text-xs font-medium text-[#6B4A6C] hover:underline">See all {reports.length} in Task management</button>
                                )}
                            </div>
                        </div>

                        {/* AI employee performance tracker */}
                        <section className={`${card} bg-[#DDC4DB] lg:col-span-12`} aria-labelledby="performance-heading">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <Trophy size={18} className="text-[#6B4A6C]" />
                                        <h2 id="performance-heading" className="font-semibold">Employee performance</h2>
                                    </div>
                                    <p className="mt-1 text-xs text-[#7D557A]">AI insights based on assigned tasks, recorded status, and reports.</p>
                                </div>
                                <button
                                    onClick={loadPerformance}
                                    disabled={performanceLoading}
                                    className="flex h-10 items-center gap-2 rounded-full bg-[#2B1A2D] px-4 text-sm font-semibold text-[#F7F1F6] transition hover:bg-[#6B4A6C] disabled:cursor-wait disabled:opacity-60"
                                >
                                    <Sparkles size={15} />{performanceLoading ? "Analyzing…" : performance ? "Refresh insights" : "Generate insights"}
                                </button>
                            </div>

                            {performanceError && <p role="alert" className="mt-4 rounded-xl border border-[#B83A7A]/25 bg-white/65 px-3 py-2 text-sm text-[#B83A7A]">{performanceError}</p>}
                            {!performance && !performanceLoading && !performanceError && (
                                <p className="mt-4 rounded-2xl bg-white/55 px-4 py-5 text-center text-sm text-[#7D557A]">Generate an AI summary to see the current employee leaderboard.</p>
                            )}
                            {performanceLoading && <p className="mt-4 py-4 text-center text-sm text-[#7D557A]">Reviewing task performance…</p>}
                            {performance && !performanceLoading && (
                                <>
                                    <p className="mt-4 rounded-2xl border border-[#6B4A6C]/10 bg-white/65 p-4 text-sm leading-relaxed text-[#3B293D]">{performance.summary}</p>
                                    {performance.metrics?.length ? (
                                        <div className="mt-4 overflow-x-auto rounded-2xl border border-[#6B4A6C]/10 bg-white/55">
                                            <table className="w-full min-w-[700px] text-left text-sm">
                                                <thead className="text-[11px] uppercase tracking-wide text-[#7D557A]">
                                                    <tr>
                                                        <th className="px-4 py-3">Rank / employee</th>
                                                        <th className="px-4 py-3">Completed</th>
                                                        <th className="px-4 py-3">Assigned</th>
                                                        <th className="px-4 py-3">Completion</th>
                                                        <th className="px-4 py-3">In progress</th>
                                                        <th className="px-4 py-3">Overdue open</th>
                                                        <th className="px-4 py-3">Reports</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {performance.metrics.map((employee) => (
                                                        <tr key={employee.employeeId || employee.employee} className="border-t border-[#6B4A6C]/10">
                                                            <td className="px-4 py-3 font-medium"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#2B1A2D] text-xs text-[#C89BC0]">{employee.rank}</span>{employee.employee}</td>
                                                            <td className="px-4 py-3">{employee.completedTasks}</td>
                                                            <td className="px-4 py-3">{employee.assignedTasks}</td>
                                                            <td className="px-4 py-3 font-semibold">{employee.completionRate}%</td>
                                                            <td className="px-4 py-3">{employee.inProgressTasks}</td>
                                                            <td className={`px-4 py-3 ${employee.overdueOpenTasks ? "font-medium text-[#B83A7A]" : ""}`}>{employee.overdueOpenTasks}</td>
                                                            <td className="px-4 py-3">{employee.reportsSubmitted}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : <p className="mt-3 text-sm text-[#7D557A]">No assigned tasks to rank yet.</p>}
                                    <p className="mt-3 text-[11px] text-[#7D557A]">Ranking reflects recorded task completion rate, with task counts shown for context. It does not measure work quality or effort.</p>
                                </>
                            )}
                        </section>

                        {/* team progress */}
                        <div className={`${card} bg-[#EFE4EC] lg:col-span-12`}>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Users size={18} className="text-[#6B4A6C]" />
                                    <h2 className="font-semibold">Team progress</h2>
                                </div>
                                <button onClick={() => go("teams")} className="text-xs font-medium text-[#6B4A6C] hover:underline">Manage teams</button>
                            </div>
                            {teams.length === 0 ? (
                                <p className="mt-4 py-4 text-center text-sm text-[#7D557A]">
                                    No teams yet. <button onClick={() => go("teams")} className="font-semibold underline">Create a team</button> to track progress here.
                                </p>
                            ) : (
                                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                    {teams.map((team) => {
                                        const st = team.stats || { total: 0, completed: 0, inProgress: 0, pending: 0 }
                                        const pct = st.total ? Math.round((st.completed / st.total) * 100) : 0
                                        return (
                                            <div key={team._id} className={`${inner} p-4`}>
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="truncate text-sm font-semibold">{team.name}</p>
                                                    <span className="shrink-0 text-xs font-semibold text-[#2B1A2D]">{pct}%</span>
                                                </div>
                                                <p className="mt-0.5 text-xs text-[#7D557A]">
                                                    {team.members?.length || 0} {(team.members?.length || 0) === 1 ? "member" : "members"} · {st.total === 0 ? "No tasks yet" : `${st.completed} of ${st.total} done`}
                                                </p>
                                                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white">
                                                    <div className="h-full rounded-full bg-[#2B1A2D] transition-all" style={{ width: `${pct}%` }} />
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>

            <ChatWidget />
        </div>
    )
}
