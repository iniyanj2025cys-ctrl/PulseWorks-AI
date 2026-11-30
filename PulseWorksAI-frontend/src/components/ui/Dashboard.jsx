import { useState, useMemo } from "react"
import {
    LayoutDashboard, ListChecks, Plus, Search, Pencil, Trash2, X, LogOut, Menu,
    ChevronLeft, ChevronRight, Bell, Flag, AlertCircle, CalendarClock, Hourglass,
    ArrowUpRight, Video
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/*
  PALETTE (black-to-plum background, light lilac cards)
  black #050305 | deep #120A13 | plum #4A2F4B | orchid #8A5F88 | peony #C89BC0
  light cards: #F3EAF1  #EFE4EC  #E8D6E6  #DDC4DB  #CFAECA
  text on cards: ink #1F1220, muted #7D557A
*/

const STATUSES = ["To Do", "In Progress", "Completed"]
const PRIORITIES = ["High", "Medium", "Low"]
const USERS = ["Iniya", "Rohith", "Meera", "Arjun"]
const STATUS_COLOR = { "To Do": "#C89BC0", "In Progress": "#8A5F88", "Completed": "#2B1A2D" }
const PRIORITY_COLOR = { High: "#B83A7A", Medium: "#8A5F88", Low: "#B898B6" }
const TL_LABEL = { "To Do": "Pending", "In Progress": "Working", "Completed": "Complete" }
const TL_COLOR = { "To Do": "#EFE4EC", "In Progress": "#E58AB4", "Completed": "#C89BC0" }

const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const addDays = (s, n) => { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return fmt(d) }
const today = fmt(new Date())
const iso = (n) => addDays(today, n)
const daysLeft = (due) => Math.round((new Date(due + "T00:00:00") - new Date(today + "T00:00:00")) / 864e5)

const seed = [
    { id: 1, title: "Design login page", description: "Finish login and register screens", assignee: "Iniya", priority: "High", status: "Completed", due: iso(-6) },
    { id: 2, title: "API integration", description: "Connect task routes to the React app", assignee: "Rohith", priority: "High", status: "In Progress", due: iso(2) },
    { id: 3, title: "Set up MongoDB schema", description: "Users, tasks and audit logs", assignee: "Arjun", priority: "Medium", status: "Completed", due: iso(-9) },
    { id: 4, title: "Role-based access", description: "Admin and member permissions", assignee: "Meera", priority: "High", status: "To Do", due: iso(-1) },
    { id: 5, title: "AI task summary", description: "Summarize long task updates", assignee: "Iniya", priority: "Medium", status: "In Progress", due: iso(4) },
    { id: 6, title: "File upload", description: "Attach documents to tasks", assignee: "Rohith", priority: "Low", status: "To Do", due: iso(9) },
    { id: 7, title: "Real-time notifications", description: "Socket events for activity feed", assignee: "Arjun", priority: "Medium", status: "To Do", due: iso(6) },
    { id: 8, title: "Write test cases", description: "Cover auth and task APIs", assignee: "Meera", priority: "Low", status: "Completed", due: iso(0) },
    { id: 9, title: "Audit logs", description: "Track admin and security actions", assignee: "Iniya", priority: "High", status: "To Do", due: iso(3) }
]

const meetings = [
    ["Sprint planning", "Google Meet", "10:00 AM"],
    ["Design review", "Zoom", "12:30 PM"],
    ["AI feature demo", "Microsoft Teams", "3:00 PM"]
]

const blank = { title: "", description: "", assignee: USERS[0], priority: "Medium", status: "To Do", due: "" }
const card = "rounded-3xl p-5 text-[#1F1220] border border-white/70 shadow-xl shadow-[#6B4A6C]/15"
const inner = "rounded-2xl border border-[#6B4A6C]/10 bg-white/55"
const field = "h-11 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-[#EFE4EC] outline-none placeholder:text-[#B898B6]/50 focus:border-[#C89BC0] focus:ring-2 focus:ring-[#C89BC0]/30 [&>option]:bg-[#1A0F1B]"
const lfield = "h-10 rounded-xl border border-[#6B4A6C]/20 bg-white/70 px-3 text-sm text-[#1F1220] outline-none focus:border-[#8A5F88]"

function Avatar({ name, size = 32, light }) {
    return (
        <span style={{ width: size, height: size }} className={`flex shrink-0 items-center justify-center rounded-full text-xs font-semibold ${light ? "bg-[#2B1A2D] text-[#C89BC0]" : "bg-[#C89BC0]/20 text-[#C89BC0] ring-1 ring-[#C89BC0]/40"}`}>{name[0]}</span>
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
    let offset = 0
    return (
        <div className="relative mx-auto h-44 w-44">
            <svg viewBox="0 0 100 100" className="-rotate-90">
                <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(107,74,108,0.15)" strokeWidth="13" />
                {data.map(([label, n]) => {
                    const len = total ? (n / total) * c : 0
                    const seg = Math.max(len - 1.5, 0)
                    const el = <circle key={label} cx="50" cy="50" r={r} fill="none" stroke={STATUS_COLOR[label]} strokeWidth="13" strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-offset} strokeLinecap="round" />
                    offset += len
                    return el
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
function Timeline({ tasks }) {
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
                                        <div style={{ gridColumn: `${Math.max(col - 1, 0) + 1} / ${col + 2}` }} className="mx-1.5 flex items-center justify-between gap-2 rounded-xl bg-[#2B1A2D] px-3 py-2.5 text-[#EFE4EC] shadow-md">
                                            <span className="truncate text-xs font-medium">{t.title}</span>
                                            <span className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px]" style={{ background: TL_COLOR[t.status] + "30", color: TL_COLOR[t.status] }}>
                                                <span className="h-1 w-1 rounded-full" style={{ background: TL_COLOR[t.status] }} />{TL_LABEL[t.status]}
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

function TaskTable({ tasks, onEdit, onDelete, onStatus }) {
    if (!tasks.length) return <p className="py-10 text-center text-sm text-[#7D557A]">No tasks found.</p>
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                    <tr className="border-b border-[#6B4A6C]/20 text-xs text-[#7D557A]">
                        {["Task", "Assigned to", "Priority", "Status", "Due", ""].map((h) => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {tasks.map((t) => (
                        <tr key={t.id} className="border-b border-[#6B4A6C]/10 transition hover:bg-white/40">
                            <td className="px-3 py-3"><p className="font-medium">{t.title}</p><p className="text-xs text-[#7D557A]">{t.description}</p></td>
                            <td className="px-3 py-3"><span className="flex items-center gap-2"><Avatar name={t.assignee} size={28} light />{t.assignee}</span></td>
                            <td className="px-3 py-3"><Chip color={PRIORITY_COLOR[t.priority]}>{t.priority}</Chip></td>
                            <td className="px-3 py-3">
                                <select value={t.status} onChange={(e) => onStatus(t.id, e.target.value)} className="rounded-lg border border-[#6B4A6C]/20 bg-white/70 px-2 py-1.5 text-xs outline-none focus:border-[#8A5F88]">
                                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                                </select>
                            </td>
                            <td className={`px-3 py-3 text-xs ${t.due && t.due < today && t.status !== "Completed" ? "font-semibold text-[#B83A7A]" : "text-[#7D557A]"}`}>{t.due || "-"}</td>
                            <td className="px-3 py-3">
                                <div className="flex justify-end gap-1">
                                    <button onClick={() => onEdit(t)} aria-label="Edit task" className="rounded-lg p-2 text-[#6B4A6C] transition hover:bg-white/70"><Pencil size={16} /></button>
                                    <button onClick={() => onDelete(t)} aria-label="Delete task" className="rounded-lg p-2 text-[#B83A7A] transition hover:bg-white/70"><Trash2 size={16} /></button>
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

export default function DashboardPage({ onLogout }) {
    const [tasks, setTasks] = useState(seed)
    const [view, setView] = useState("dashboard")
    const [navOpen, setNavOpen] = useState(false)
    const [query, setQuery] = useState("")
    const [fStatus, setFStatus] = useState("All")
    const [fPriority, setFPriority] = useState("All")
    const [modal, setModal] = useState(null)
    const [toDelete, setToDelete] = useState(null)

    const open = (t) => t.status !== "Completed"
    const byStatus = STATUSES.map((s) => [s, tasks.filter((t) => t.status === s).length])
    const byPriority = PRIORITIES.map((p) => [p, tasks.filter((t) => t.priority === p).length])
    const n = tasks.length
    const stats = [
        ["Priority tasks", tasks.filter((t) => t.priority === "High" && open(t)).length, Flag, "#F3EAF1"],
        ["Overdue tasks", tasks.filter((t) => t.due && t.due < today && open(t)).length, AlertCircle, "#E8D6E6"],
        ["Upcoming tasks", tasks.filter((t) => t.due >= today && daysLeft(t.due) <= 7 && open(t)).length, CalendarClock, "#DDC4DB"],
        ["Pending tasks", byStatus[0][1], Hourglass, "#CFAECA"]
    ]
    const deadlines = [...tasks].filter(open).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4)

    const filtered = useMemo(() => tasks.filter((t) =>
        (fStatus === "All" || t.status === fStatus) &&
        (fPriority === "All" || t.priority === fPriority) &&
        (t.title + t.description + t.assignee).toLowerCase().includes(query.toLowerCase())
    ), [tasks, fStatus, fPriority, query])

    const setForm = (k, v) => setModal((m) => ({ ...m, form: { ...m.form, [k]: v } }))
    function save(e) {
        e.preventDefault()
        const f = modal.form
        setTasks((ts) => (modal.id ? ts.map((t) => (t.id === modal.id ? { ...f, id: modal.id } : t)) : [{ ...f, id: Date.now() }, ...ts]))
        setModal(null)
    }
    const changeStatus = (id, status) => setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status } : t)))
    const remove = () => { setTasks((ts) => ts.filter((t) => t.id !== toDelete.id)); setToDelete(null) }
    const go = (id) => { setView(id); setNavOpen(false) }

    const nav = [["dashboard", "Dashboard", LayoutDashboard], ["tasks", "Task management", ListChecks]]

    return (
        <div className="flex min-h-screen gap-3 bg-cover bg-fixed bg-center p-3 text-[#1F1220]" style={{ backgroundImage: "url(/background2.jpg), linear-gradient(180deg,#E6DCEF,#C7B3DC)" }}>

            {navOpen && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setNavOpen(false)} />}

            {/* LEFT NAVIGATION: icon rail that opens on click */}
            <aside className={`fixed left-3 top-3 z-40 flex h-[calc(100vh-1.5rem)] flex-col rounded-3xl border border-white/10 bg-[#120A13]/95 p-3 backdrop-blur-xl transition-all duration-300 md:sticky ${navOpen ? "w-60 translate-x-0" : "w-[72px] -translate-x-[120%] md:translate-x-0"}`}>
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
                        <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${view === id ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}>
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

                <div className="mb-6 flex items-center gap-3">
                    <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button>
                    <div className="relative max-w-sm flex-1">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7D557A]" />
                        <input value={query} onChange={(e) => { setQuery(e.target.value); setView("tasks") }} placeholder="Search tasks..." className="h-11 w-full rounded-full border border-white/70 bg-white/60 pl-10 pr-4 text-sm text-[#1F1220] outline-none placeholder:text-[#7D557A]/70 focus:border-[#8A5F88]" />
                    </div>
                    <div className="ml-auto flex items-center gap-3">
                        <button aria-label="Notifications" className="relative rounded-full border border-white/70 bg-white/60 p-2.5"><Bell size={17} /><span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#E58AB4]" /></button>
                        <div className="flex items-center gap-2.5 rounded-full border border-white/70 bg-white/60 py-1.5 pl-1.5 pr-4">
                            <Avatar name="Admin" light />
                            <span className="hidden text-sm font-medium sm:block">Admin<span className="block text-[11px] font-normal text-[#7D557A]">Workspace</span></span>
                        </div>
                    </div>
                </div>

                <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-semibold">{view === "dashboard" ? "Workspace Overview" : "Task management"}</h1>
                        <p className="text-sm text-[#6B4A6C]">{view === "dashboard" ? "Task statistics by status and priority" : "Create, edit, delete, assign and track tasks"}</p>
                    </div>
                    <Button onClick={() => setModal({ id: null, form: { ...blank } })} className="h-11 rounded-full bg-[#2B1A2D] px-6 font-semibold text-[#F7F1F6] hover:bg-[#6B4A6C]"><Plus size={17} /> New task</Button>
                </div>

                {/* DASHBOARD */}
                {view === "dashboard" && (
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
                                <button onClick={() => setView("tasks")} className="text-xs font-medium text-[#6B4A6C] hover:underline">View all</button>
                            </div>
                            <div className="mt-4 flex flex-col gap-2.5">
                                {deadlines.map((t) => {
                                    const d = daysLeft(t.due)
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
                        <div className={`${card} bg-[#F3EAF1] lg:col-span-9`}><Timeline tasks={tasks} /></div>

                        {/* meetings */}
                        <div className={`${card} bg-[#DDC4DB] lg:col-span-3`}>
                            <div className="flex items-center justify-between">
                                <h2 className="font-semibold">Meetings</h2>
                                <CalendarClock size={18} className="text-[#6B4A6C]" />
                            </div>
                            <div className="mt-4 flex flex-col gap-2.5">
                                {meetings.map(([title, where, time]) => (
                                    <div key={title} className={`${inner} flex items-center gap-3 p-3`}>
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#C89BC0]"><Video size={16} /></span>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium">{title}</p>
                                            <p className="text-xs text-[#7D557A]">{where}</p>
                                        </div>
                                        <span className="text-xs font-medium text-[#6B4A6C]">{time}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* priority */}
                        <div className={`${card} bg-[#CFAECA] lg:col-span-12`}>
                            <h2 className="font-semibold">Tasks by priority</h2>
                            <div className="mt-5 grid gap-6 sm:grid-cols-3">
                                {byPriority.map(([p, c]) => (
                                    <div key={p}>
                                        <div className="mb-1.5 flex justify-between text-sm"><span>{p}</span><b>{c}</b></div>
                                        <div className="h-3 rounded-full bg-white/50"><div className="h-full rounded-full transition-all" style={{ width: `${n ? (c / n) * 100 : 0}%`, background: p === "Low" ? "#6B4A6C" : PRIORITY_COLOR[p] }} /></div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* TASK MANAGEMENT */}
                {view === "tasks" && (
                    <div className={`${card} bg-[#EFE4EC]`}>
                        <div className="mb-4 flex flex-wrap gap-3">
                            <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} className={lfield}>
                                {["All", ...STATUSES].map((s) => <option key={s} value={s}>{s === "All" ? "All statuses" : s}</option>)}
                            </select>
                            <select value={fPriority} onChange={(e) => setFPriority(e.target.value)} className={lfield}>
                                {["All", ...PRIORITIES].map((p) => <option key={p} value={p}>{p === "All" ? "All priorities" : p}</option>)}
                            </select>
                            {query && <button onClick={() => setQuery("")} className="flex items-center gap-1.5 rounded-full bg-white/70 px-3 text-xs">“{query}” <X size={13} /></button>}
                        </div>
                        <TaskTable tasks={filtered} onEdit={(t) => setModal({ id: t.id, form: { ...t } })} onDelete={setToDelete} onStatus={changeStatus} />
                    </div>
                )}
            </main>

            {/* CREATE / EDIT MODAL */}
            {modal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setModal(null)}>
                    <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-[#1A0F1B] p-6 shadow-2xl">
                        <div className="mb-5 flex items-center justify-between">
                            <h2 className="text-xl font-semibold">{modal.id ? "Edit task" : "Create task"}</h2>
                            <button type="button" onClick={() => setModal(null)} aria-label="Close" className="rounded-lg p-2 hover:bg-white/10"><X size={18} /></button>
                        </div>
                        <div className="flex flex-col gap-4">
                            <div className="grid gap-2">
                                <Label htmlFor="title">Title</Label>
                                <Input id="title" required value={modal.form.title} onChange={(e) => setForm("title", e.target.value)} placeholder="What needs to be done?" className={field} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="desc">Description</Label>
                                <textarea id="desc" rows={3} value={modal.form.description} onChange={(e) => setForm("description", e.target.value)} placeholder="Add a few details" className={`${field} h-auto py-2`} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2"><Label>Assign to</Label><select value={modal.form.assignee} onChange={(e) => setForm("assignee", e.target.value)} className={field}>{USERS.map((u) => <option key={u}>{u}</option>)}</select></div>
                                <div className="grid gap-2"><Label>Due date</Label><input type="date" value={modal.form.due} onChange={(e) => setForm("due", e.target.value)} className={`${field} [color-scheme:dark]`} /></div>
                                <div className="grid gap-2"><Label>Priority</Label><select value={modal.form.priority} onChange={(e) => setForm("priority", e.target.value)} className={field}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></div>
                                <div className="grid gap-2"><Label>Status</Label><select value={modal.form.status} onChange={(e) => setForm("status", e.target.value)} className={field}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
                            </div>
                        </div>
                        <div className="mt-6 flex justify-end gap-3">
                            <Button type="button" variant="outline" onClick={() => setModal(null)} className="h-11 rounded-full border-white/20 bg-transparent text-[#EFE4EC] hover:bg-white/10 hover:text-[#EFE4EC]">Cancel</Button>
                            <Button type="submit" className="h-11 rounded-full bg-[#C89BC0] px-6 font-semibold text-[#1A0F1B] hover:bg-[#EFE4EC]">{modal.id ? "Save changes" : "Create task"}</Button>
                        </div>
                    </form>
                </div>
            )}

            {/* DELETE CONFIRM */}
            {toDelete && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setToDelete(null)}>
                    <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#1A0F1B] p-6 shadow-2xl">
                        <h2 className="text-xl font-semibold">Delete task?</h2>
                        <p className="mt-2 text-sm text-[#B898B6]">“{toDelete.title}” will be removed permanently.</p>
                        <div className="mt-6 flex justify-end gap-3">
                            <Button variant="outline" onClick={() => setToDelete(null)} className="h-11 rounded-full border-white/20 bg-transparent text-[#EFE4EC] hover:bg-white/10 hover:text-[#EFE4EC]">Cancel</Button>
                            <Button onClick={remove} className="h-11 rounded-full bg-[#E58AB4] px-6 font-semibold text-[#1A0F1B] hover:bg-[#EFE4EC]">Delete</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
