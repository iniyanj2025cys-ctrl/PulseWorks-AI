import { useEffect, useMemo, useState } from "react"
import {
    LayoutDashboard, ListChecks, LogOut, Menu, ChevronLeft, Search, Bell,
    Flag, Clock, Loader, CheckCircle2, Video, CalendarClock, PartyPopper, AlertCircle
} from "lucide-react"
import { Button } from "@/components/ui/button"

/*
  EMPLOYEE DASHBOARD

  Needs the backend routes:
    GET   /api/tasks              -> returns ONLY this employee's tasks (filtered server-side)
    PATCH /api/tasks/:id/status   -> body { status }

  Reads the token + user saved by the login page (localStorage or sessionStorage).

  Props (all optional):
    onNavigate(id)  -> id is "dashboard" | "tasks"
    onLogout()
    meetings        -> [{ id, title, platform, time }]  (no backend yet, so pass your own or leave empty)
*/

const API_URL = "http://localhost:3000/api"
const STATUSES = ["Pending", "In Progress", "Completed"]
const PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 }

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

const nav = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["tasks", "My tasks", ListChecks],
]

/* ---------- helpers ---------- */
const pad = (n) => String(n).padStart(2, "0")
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayNum = (key) => {
    const [y, m, d] = key.split("-").map(Number)
    return Date.UTC(y, m - 1, d) / 86400000
}
const dueKey = (t) => String(t.dueDate).slice(0, 10)
const dueLabel = (n) =>
    n < 0 ? `${-n}d overdue` : n === 0 ? "Due today" : n === 1 ? "Due tomorrow" : `Due in ${n}d`

const getAuth = () => {
    try {
        const token = localStorage.getItem("token") || sessionStorage.getItem("token")
        const raw = localStorage.getItem("user") || sessionStorage.getItem("user")
        return { token, user: raw ? JSON.parse(raw) : null }
    } catch {
        return { token: null, user: null }
    }
}

const greeting = () => {
    const h = new Date().getHours()
    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}

/* ---------- small pieces ---------- */
function Card({ className = "", children }) {
    return (
        <div className={`rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-5 shadow-xl shadow-[#6B4A6C]/10 ${className}`}>
            {children}
        </div>
    )
}

function StatCard({ icon: Icon, label, value, total }) {
    return (
        <Card>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#EFE4EC]">
                <Icon size={20} />
            </span>
            <p className="mt-4 text-sm text-[#7D557A]">{label}</p>
            <p className="text-3xl font-semibold text-[#1F1220]">
                {value}<span className="text-lg text-[#7D557A]">/{total}</span>
            </p>
        </Card>
    )
}

function StatusSelect({ value, onChange }) {
    return (
        <span className="relative inline-flex items-center">
            <span className={`pointer-events-none absolute left-3 h-2 w-2 rounded-full ${STATUS_DOT[value]}`} />
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="h-9 cursor-pointer appearance-none rounded-full border border-[#D8C2D6] bg-white pl-7 pr-4 text-xs font-medium text-[#1F1220] outline-none focus:ring-2 focus:ring-[#C89BC0]/50"
            >
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
        </span>
    )
}

function Donut({ counts, total }) {
    const r = 70
    const c = 2 * Math.PI * r
    const segs = [
        { n: counts.Completed, color: "#2B1A2D" },
        { n: counts["In Progress"], color: "#8A5F88" },
        { n: counts.Pending, color: "#C89BC0" },
    ]
    let offset = 0
    const pct = total ? Math.round((counts.Completed / total) * 100) : 0
    return (
        <div className="relative mx-auto h-48 w-48">
            <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90">
                <circle cx="90" cy="90" r={r} fill="none" stroke="#E3D1E1" strokeWidth="22" />
                {total > 0 && segs.map((s, i) => {
                    const len = (s.n / total) * c
                    const el = (
                        <circle
                            key={i} cx="90" cy="90" r={r} fill="none" stroke={s.color} strokeWidth="22"
                            strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
                        />
                    )
                    offset += len
                    return el
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-4xl font-bold text-[#1F1220]">{pct}%</span>
                <span className="text-xs text-[#7D557A]">complete</span>
            </div>
        </div>
    )
}

/* ---------- page ---------- */
export default function EmployeeDashboard({ onNavigate, onLogout, meetings = [] }) {
    const { token, user } = useMemo(getAuth, [])
    const [navOpen, setNavOpen] = useState(false)
    const [tasks, setTasks] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState("")
    const [query, setQuery] = useState("")
    const [filter, setFilter] = useState("All")

    const todayKey = fmt(new Date())
    const todayNum = dayNum(todayKey)
    const firstName = (user?.fullName || "there").split(" ")[0]

    /* load my tasks */
    useEffect(() => {
        const load = async () => {
            try {
                const res = await fetch(`${API_URL}/tasks`, {
                    headers: { Authorization: `Bearer ${token}` },
                })
                if (res.status === 401) return onLogout?.()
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
        load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    /* change status (optimistic, rolls back on failure) */
    const changeStatus = async (id, status) => {
        const previous = tasks
        setTasks((list) => list.map((t) => (t._id === id ? { ...t, status } : t)))
        try {
            const res = await fetch(`${API_URL}/tasks/${id}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ status }),
            })
            if (!res.ok) throw new Error("Failed to update status")
        } catch (e) {
            console.error(e)
            setTasks(previous)
            setError("Could not update the task status. Please try again.")
        }
    }

    /* derived data */
    const withDays = useMemo(
        () => tasks.map((t) => ({ ...t, days: dayNum(dueKey(t)) - todayNum })),
        [tasks, todayNum]
    )
    const open = withDays.filter((t) => t.status !== "Completed")
    const overdue = open.filter((t) => t.days < 0)
    const dueThisWeek = open.filter((t) => t.days >= 0 && t.days <= 6)

    const counts = {
        Pending: tasks.filter((t) => t.status === "Pending").length,
        "In Progress": tasks.filter((t) => t.status === "In Progress").length,
        Completed: tasks.filter((t) => t.status === "Completed").length,
    }

    const focus = [...open]
        .sort((a, b) => a.days - b.days || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
        .slice(0, 3)

    const deadlines = [...open].sort((a, b) => a.days - b.days).slice(0, 4)

    const visible = withDays
        .filter((t) => {
            if (filter === "Today") return t.days === 0 && t.status !== "Completed"
            if (filter === "This week") return t.days >= 0 && t.days <= 6 && t.status !== "Completed"
            if (filter === "Overdue") return t.days < 0 && t.status !== "Completed"
            return true
        })
        .filter((t) => {
            const q = query.trim().toLowerCase()
            return !q || t.title.toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q)
        })
        .sort((a, b) => a.days - b.days)

    const week = useMemo(() => {
        const start = new Date()
        start.setDate(start.getDate() - start.getDay()) // Sunday
        return Array.from({ length: 7 }, (_, i) => {
            const d = new Date(start)
            d.setDate(start.getDate() + i)
            const key = fmt(d)
            return {
                key,
                num: d.getDate(),
                name: d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
                isToday: key === todayKey,
                items: withDays.filter((t) => dueKey(t) === key),
            }
        })
    }, [withDays, todayKey])

    const notifications = overdue.length + open.filter((t) => t.days === 1).length
    const go = (id) => { onNavigate?.(id); setNavOpen(false) }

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
                        <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === "dashboard" ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}>
                            <Icon size={20} className="shrink-0" />{navOpen && label}
                        </button>
                    ))}
                </nav>
                <button onClick={onLogout} title="Log out" className={`mt-auto flex items-center gap-3 rounded-2xl p-3 text-sm font-medium text-[#EFE4EC]/70 transition hover:bg-white/10 ${navOpen ? "" : "justify-center"}`}>
                    <LogOut size={20} className="shrink-0" />{navOpen && "Log out"}
                </button>
            </aside>

            {/* MAIN */}
            <main className="min-w-0 flex-1 px-1 py-1 sm:px-3">

                {/* TOP BAR */}
                <div className="mb-6 flex items-center gap-3">
                    <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button>
                    <div className="relative max-w-md flex-1">
                        <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7D557A]" />
                        <input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search my tasks…"
                            className="h-12 w-full rounded-full border border-white/80 bg-white/80 pl-11 pr-4 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"
                        />
                    </div>
                    <div className="ml-auto flex items-center gap-3">
                        <span className="relative flex h-11 w-11 items-center justify-center rounded-full border border-white/80 bg-white/80">
                            <Bell size={18} />
                            {notifications > 0 && <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-[#B83A7A]" />}
                        </span>
                        <div className="flex items-center gap-3 rounded-full border border-white/80 bg-white/80 py-1.5 pl-1.5 pr-5">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2B1A2D] text-sm font-semibold text-[#EFE4EC]">
                                {firstName[0]?.toUpperCase()}
                            </span>
                            <span className="hidden leading-tight sm:block">
                                <span className="block text-sm font-semibold">{user?.fullName || "Employee"}</span>
                                <span className="block text-xs text-[#7D557A]">Employee</span>
                            </span>
                        </div>
                    </div>
                </div>

                {/* GREETING */}
                <div className="mb-5">
                    <h1 className="text-3xl font-semibold sm:text-4xl">{greeting()}, {firstName}</h1>
                    <p className="mt-1 text-sm text-[#6B4A6C]">
                        {loading
                            ? "Loading your tasks…"
                            : `${dueThisWeek.length} due this week${overdue.length ? ` · ${overdue.length} overdue` : ""}`}
                    </p>
                </div>

                {error && (
                    <div className="mb-5 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]">
                        <AlertCircle size={18} className="shrink-0" /> {error}
                    </div>
                )}

                <div className="grid gap-3 xl:grid-cols-[1fr_320px]">

                    {/* LEFT COLUMN */}
                    <div className="flex min-w-0 flex-col gap-3">

                        <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">

                            {/* TODAY'S FOCUS */}
                            <div className="rounded-3xl border border-white/10 bg-[#2B1A2D] p-6 text-[#EFE4EC] shadow-xl shadow-[#2B1A2D]/25">
                                <p className="text-xs font-semibold tracking-[3px] text-[#C89BC0]">TODAY'S FOCUS</p>

                                {focus.length === 0 ? (
                                    <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 text-center">
                                        <PartyPopper size={34} className="text-[#C89BC0]" />
                                        <p className="text-lg font-semibold">You're all caught up</p>
                                        <p className="text-sm text-[#EFE4EC]/60">No open tasks right now.</p>
                                    </div>
                                ) : (
                                    <ul className="mt-4 flex flex-col gap-3">
                                        {focus.map((t) => (
                                            <li key={t._id} className="rounded-2xl bg-white/10 p-4">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <p className="font-semibold">{t.title}</p>
                                                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${PRIORITY_STYLE[t.priority]} bg-white/90`}>{t.priority}</span>
                                                    <span className={`ml-auto text-xs ${t.days < 0 ? "font-semibold text-[#F2A6CB]" : "text-[#EFE4EC]/60"}`}>{dueLabel(t.days)}</span>
                                                </div>
                                                <div className="mt-3 flex gap-2">
                                                    {t.status === "Pending" && (
                                                        <Button onClick={() => changeStatus(t._id, "In Progress")} className="h-9 rounded-lg bg-[#C89BC0] px-4 text-xs font-semibold text-[#1A0F1B] hover:bg-[#D8B3D2]">Start</Button>
                                                    )}
                                                    <Button onClick={() => changeStatus(t._id, "Completed")} variant="outline" className="h-9 rounded-lg border-white/30 bg-transparent px-4 text-xs font-semibold text-[#EFE4EC] hover:bg-white/10 hover:text-[#EFE4EC]">Mark done</Button>
                                                    {t.status === "In Progress" && <span className="ml-auto self-center text-xs text-[#C89BC0]">● In progress</span>}
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>

                            {/* PROGRESS */}
                            <Card>
                                <p className="text-lg font-semibold">My progress</p>
                                <div className="mt-3"><Donut counts={counts} total={tasks.length} /></div>
                                <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
                                    {STATUSES.map((s) => (
                                        <span key={s} className="flex items-center gap-1.5">
                                            <span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s]}`} />{s} <b>{counts[s]}</b>
                                        </span>
                                    ))}
                                </div>
                            </Card>
                        </div>

                        {/* STATS */}
                        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                            <StatCard icon={Flag} label="Assigned to me" value={tasks.length} total={tasks.length} />
                            <StatCard icon={Loader} label="In progress" value={counts["In Progress"]} total={tasks.length} />
                            <StatCard icon={Clock} label="Due this week" value={dueThisWeek.length} total={tasks.length} />
                            <StatCard icon={CheckCircle2} label="Completed" value={counts.Completed} total={tasks.length} />
                        </div>

                        {/* MY TASKS */}
                        <Card>
                            <div className="flex flex-wrap items-center gap-3">
                                <p className="text-lg font-semibold">My tasks</p>
                                <div className="ml-auto flex flex-wrap gap-2">
                                    {["All", "Today", "This week", "Overdue"].map((f) => (
                                        <button
                                            key={f}
                                            onClick={() => setFilter(f)}
                                            className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${filter === f ? "bg-[#2B1A2D] text-[#EFE4EC]" : "border border-[#D8C2D6] bg-white text-[#6B4A6C] hover:bg-[#F1E4EF]"}`}
                                        >{f}</button>
                                    ))}
                                </div>
                            </div>

                            <ul className="mt-4 flex flex-col gap-2">
                                {loading && <li className="py-8 text-center text-sm text-[#7D557A]">Loading…</li>}
                                {!loading && visible.length === 0 && (
                                    <li className="py-8 text-center text-sm text-[#7D557A]">No tasks to show here.</li>
                                )}
                                {visible.map((t) => (
                                    <li key={t._id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/80 px-4 py-3">
                                        <div className="min-w-0 flex-1">
                                            <p className={`truncate font-medium ${t.status === "Completed" ? "text-[#7D557A] line-through" : ""}`}>{t.title}</p>
                                            <p className={`text-xs ${t.days < 0 && t.status !== "Completed" ? "font-semibold text-[#B83A7A]" : "text-[#7D557A]"}`}>
                                                {t.status === "Completed" ? "Done" : dueLabel(t.days)}
                                            </p>
                                        </div>
                                        <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${PRIORITY_STYLE[t.priority]}`}>{t.priority}</span>
                                        <StatusSelect value={t.status} onChange={(s) => changeStatus(t._id, s)} />
                                    </li>
                                ))}
                            </ul>
                        </Card>

                        {/* WEEK TIMELINE */}
                        <Card>
                            <p className="text-lg font-semibold">This week</p>
                            <div className="mt-4 grid grid-cols-7 gap-2">
                                {week.map((d) => (
                                    <div key={d.key} className={`min-h-[120px] rounded-2xl p-2 ${d.isToday ? "bg-[#E3D1E1]" : "bg-white/60"}`}>
                                        <p className={`text-xl font-semibold ${d.isToday ? "text-[#B83A7A]" : ""}`}>{d.num}</p>
                                        <p className="mb-2 text-[10px] font-medium tracking-wider text-[#7D557A]">{d.name}</p>
                                        <div className="flex flex-col gap-1">
                                            {d.items.slice(0, 3).map((t) => (
                                                <span key={t._id} title={t.title} className={`truncate rounded-md px-1.5 py-1 text-[10px] font-medium ${t.status === "Completed" ? "bg-[#2B1A2D]/10 text-[#7D557A] line-through" : "bg-[#2B1A2D] text-[#EFE4EC]"}`}>
                                                    {t.title}
                                                </span>
                                            ))}
                                            {d.items.length > 3 && <span className="text-[10px] text-[#7D557A]">+{d.items.length - 3} more</span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    </div>

                    {/* RIGHT COLUMN */}
                    <div className="flex min-w-0 flex-col gap-3">

                        {/* DEADLINES */}
                        <Card>
                            <p className="text-lg font-semibold">Deadlines</p>
                            <ul className="mt-4 flex flex-col gap-2">
                                {deadlines.length === 0 && <li className="py-4 text-center text-sm text-[#7D557A]">Nothing coming up.</li>}
                                {deadlines.map((t) => (
                                    <li key={t._id} className="flex items-center gap-3 rounded-2xl bg-white/80 px-4 py-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold">{t.title}</p>
                                            <p className={`text-xs ${t.days < 0 ? "font-semibold text-[#B83A7A]" : "text-[#7D557A]"}`}>{dueLabel(t.days)}</p>
                                        </div>
                                        <span className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium shadow-sm">
                                            <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[t.status]}`} />{t.status}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </Card>

                        {/* MEETINGS */}
                        <Card className="bg-[#E3D1E1]/80">
                            <div className="flex items-center">
                                <p className="text-lg font-semibold">Meetings</p>
                                <CalendarClock size={18} className="ml-auto text-[#6B4A6C]" />
                            </div>
                            <ul className="mt-4 flex flex-col gap-2">
                                {meetings.length === 0 && <li className="py-4 text-center text-sm text-[#7D557A]">No meetings scheduled.</li>}
                                {meetings.map((m) => (
                                    <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-white/80 px-4 py-3">
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#EFE4EC]"><Video size={18} /></span>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold">{m.title}</p>
                                            <p className="text-xs text-[#7D557A]">{m.platform}</p>
                                        </div>
                                        <span className="text-xs font-medium">{m.time}</span>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </div>
                </div>
            </main>
        </div>
    )
}