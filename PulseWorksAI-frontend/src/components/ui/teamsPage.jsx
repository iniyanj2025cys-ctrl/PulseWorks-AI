import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
    LayoutDashboard, ListChecks, ClipboardPlus, Users, LogOut, Menu, ChevronLeft,
    Plus, Pencil, Trash2, X, AlertCircle, CheckCircle2, Inbox, Search, RefreshCw, CalendarDays
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { API_URL, authHeaders, clearSession } from "@/lib/auth"

/*
  TEAMS (admin)

  Backend routes used:
    GET    /api/teams           -> every team with members + task progress
    POST   /api/teams           -> { name, description, memberIds }
    PUT    /api/teams/:id       -> { name, description, memberIds }
    DELETE /api/teams/:id
    GET    /api/employees       -> people you can tick as members

  Add this route in App.jsx:
    <Route path="/teams" element={<ProtectedRoute roles={["admin"]}><TeamsPage /></ProtectedRoute>} />

  Members you add or remove get a notification automatically (done by the server).
*/

const PATHS = {
    dashboard: "/dashboard",
    tasks: "/task-management",
    create: "/taskform",
    teams: "/teams",
    meetings: "/meetings",
    employees: "/employee",
    login: "/login",
}

const nav = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["tasks", "Task management", ListChecks],
    ["create", "Create task", ClipboardPlus],
    ["teams", "Teams", Users],
    ["meetings", "Meetings", CalendarDays],
]

const blank = { id: null, name: "", description: "", memberIds: [], leaderId: "", roles: {} }

/* ---------- small pieces ---------- */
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

function Initial({ name, className = "" }) {
    return (
        <span title={name} className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#F3EAF1] bg-[#2B1A2D] text-xs font-semibold text-[#EFE4EC] ${className}`}>
            {(name || "?")[0].toUpperCase()}
        </span>
    )
}

const inputCls = "h-11 w-full rounded-xl border border-[#D8C2D6] bg-white px-3 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"

/* ---------- page ---------- */
export default function TeamsPage({ onLogout }) {
    const navigate = useNavigate()
    const handleLogout = onLogout ?? (() => {
        clearSession()
        navigate(PATHS.login, { replace: true })
    })

    const [navOpen, setNavOpen] = useState(false)
    const [teams, setTeams] = useState([])
    const [employees, setEmployees] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")
    const [query, setQuery] = useState("")

    const [form, setForm] = useState(null)          // null = closed, else { id, name, description, memberIds }
    const [memberQuery, setMemberQuery] = useState("")
    const [saving, setSaving] = useState(false)
    const [formError, setFormError] = useState("")
    const [deleting, setDeleting] = useState(null)
    const [deleteBusy, setDeleteBusy] = useState(false)

    /* READ: teams + employees */
    const loadAll = async () => {
        setError("")
        try {
            const [tRes, eRes] = await Promise.all([
                fetch(`${API_URL}/teams`, { headers: authHeaders() }),
                fetch(`${API_URL}/employees`, { headers: authHeaders() }),
            ])
            if (tRes.status === 401 || eRes.status === 401) return handleLogout()
            const tBody = await tRes.json().catch(() => [])
            const eBody = await eRes.json().catch(() => [])
            if (!tRes.ok) throw new Error(tBody.error || "Failed to load teams")
            if (!eRes.ok) throw new Error(eBody.error || "Failed to load employees")
            setTeams(tBody)
            setEmployees(eBody)
        } catch (e) {
            console.error("Error loading teams:", e)
            setError(e instanceof TypeError ? "Cannot reach the server. Is the backend running?" : e.message || "Could not load teams")
        } finally {
            setLoading(false)
        }
    }
    useEffect(() => {
        loadAll()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (!notice) return
        const t = setTimeout(() => setNotice(""), 3500)
        return () => clearTimeout(t)
    }, [notice])

    /* form helpers */
    const openCreate = () => { setForm({ ...blank }); setMemberQuery(""); setFormError("") }
    const openEdit = (t) => {
        setForm({
            id: t._id,
            name: t.name,
            description: t.description || "",
            memberIds: t.members.map((m) => m._id),
            leaderId: t.leader?._id || "",
            roles: Object.fromEntries((t.memberRoles || []).map((entry) => [entry.employee?._id || entry.employee, entry.role])),
        })
        setMemberQuery("")
        setFormError("")
    }
    const toggleMember = (id) =>
        setForm((f) => ({
            ...f,
            memberIds: f.memberIds.includes(id)
                ? (id === f.leaderId ? f.memberIds : f.memberIds.filter((x) => x !== id))
                : [...f.memberIds, id],
        }))

    const shownEmployees = useMemo(() => {
        const q = memberQuery.trim().toLowerCase()
        return employees.filter((e) => !q || e.name.toLowerCase().includes(q) || (e.email || "").toLowerCase().includes(q))
    }, [employees, memberQuery])

    const selectAllShown = () =>
        setForm((f) => ({ ...f, memberIds: [...new Set([...f.memberIds, ...shownEmployees.map((e) => e._id)])] }))
    const clearAll = () => setForm((f) => ({ ...f, memberIds: f.leaderId ? [f.leaderId] : [] }))
    const chooseLeader = (leaderId) => setForm((f) => ({ ...f, leaderId, memberIds: leaderId ? [...new Set([...f.memberIds, leaderId])] : f.memberIds }))

    /* CREATE / UPDATE */
    const save = async (ev) => {
        ev.preventDefault()
        const name = form.name.trim()
        if (name.length < 2) return setFormError("Give the team a name (at least 2 characters)")
        if (!form.leaderId) return setFormError("Choose a team leader")
        if (!form.memberIds.length) return setFormError("Select at least one team member")
        setSaving(true)
        setFormError("")
        try {
            const res = await fetch(form.id ? `${API_URL}/teams/${form.id}` : `${API_URL}/teams`, {
                method: form.id ? "PUT" : "POST",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({
                    name,
                    description: form.description.trim(),
                    memberIds: form.memberIds,
                    leaderId: form.leaderId,
                    memberRoles: form.memberIds.filter((id) => id !== form.leaderId).map((employee) => ({ employee, role: (form.roles[employee] || "Team Member").trim() })),
                }),
            })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not save the team")

            setTeams((list) => {
                const next = form.id ? list.map((t) => (t._id === body._id ? body : t)) : [...list, body]
                return next.sort((a, b) => a.name.localeCompare(b.name))
            })
            setNotice(form.id ? `Team “${body.name}” updated.` : `Team “${body.name}” created.`)
            setForm(null)
        } catch (e) {
            console.error("Error saving team:", e)
            setFormError(e.message || "Could not save the team")
        } finally {
            setSaving(false)
        }
    }

    /* DELETE */
    const confirmDelete = async () => {
        if (!deleting) return
        setDeleteBusy(true)
        try {
            const res = await fetch(`${API_URL}/teams/${deleting._id}`, { method: "DELETE", headers: authHeaders() })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not delete the team")
            setTeams((list) => list.filter((t) => t._id !== deleting._id))
            setNotice(`Team “${deleting.name}” deleted. Its tasks were kept.`)
        } catch (e) {
            console.error("Error deleting team:", e)
            setError(e.message || "Could not delete the team")
        } finally {
            setDeleteBusy(false)
            setDeleting(null)
        }
    }

    const visible = teams.filter((t) => {
        const q = query.trim().toLowerCase()
        return !q || t.name.toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q)
    })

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
                        <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === "teams" ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}>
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

                <div className="mb-5 flex flex-wrap items-center gap-3">
                    <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button>
                    <div>
                        <h1 className="text-3xl font-semibold">Teams</h1>
                        <p className="text-sm text-[#6B4A6C]">Set a team lead, define member roles, and assign tasks to the team</p>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                        <Button onClick={loadAll} variant="outline" aria-label="Refresh" className="h-12 rounded-full border-[#D8C2D6] bg-white px-4 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                            <RefreshCw size={16} /> Refresh
                        </Button>
                        <Button onClick={openCreate} className="h-12 rounded-full bg-[#2B1A2D] px-6 font-semibold text-[#F7F1F6] shadow-lg shadow-[#2B1A2D]/20 hover:bg-[#6B4A6C]">
                            <Plus size={18} /> New Team
                        </Button>
                    </div>
                </div>

                {notice && (
                    <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#2B1A2D] px-4 py-3 text-sm text-[#EFE4EC]">
                        <CheckCircle2 size={18} className="text-[#C89BC0]" /> {notice}
                    </div>
                )}
                {error && (
                    <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]">
                        <AlertCircle size={18} className="shrink-0" /> {error}
                        <button onClick={loadAll} className="ml-auto font-semibold underline">Retry</button>
                    </div>
                )}

                <div className="relative mb-4 max-w-md">
                    <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7D557A]" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search teams…" className="h-11 w-full rounded-full border border-[#D8C2D6] bg-white pl-11 pr-4 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50" />
                </div>

                {loading && <p className="py-16 text-center text-[#7D557A]">Loading teams…</p>}

                {!loading && visible.length === 0 && (
                    <div className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 py-14 text-center shadow-xl shadow-[#6B4A6C]/10">
                        <Inbox size={36} className="mx-auto text-[#C89BC0]" />
                        <p className="mt-2 font-semibold">{teams.length === 0 ? "No teams yet" : "No teams match your search"}</p>
                        <p className="text-xs text-[#7D557A]">{teams.length === 0 ? "Create a team, assign a lead and member roles, then assign tasks to the team." : "Try a different word."}</p>
                        {teams.length === 0 && (
                            <Button onClick={openCreate} className="mt-4 h-10 rounded-full bg-[#2B1A2D] px-5 text-[#F7F1F6] hover:bg-[#6B4A6C]"><Plus size={16} /> Create team</Button>
                        )}
                    </div>
                )}

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {visible.map((t) => {
                        const { total, completed } = t.stats || { total: 0, completed: 0 }
                        const pct = total ? Math.round((completed / total) * 100) : 0
                        return (
                            <div key={t._id} className="flex flex-col rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-5 shadow-lg shadow-[#6B4A6C]/10">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <h3 className="truncate text-lg font-semibold">{t.name}</h3>
                                        <p className="line-clamp-2 min-h-[2.5rem] text-sm text-[#6B4A6C]">{t.description || "No description"}</p>
                                    </div>
                                    <button onClick={() => openEdit(t)} title="Edit team" aria-label={`Edit ${t.name}`} className="rounded-xl p-2 text-[#6B4A6C] hover:bg-[#E3D1E1]"><Pencil size={17} /></button>
                                    <button onClick={() => setDeleting(t)} title="Delete team" aria-label={`Delete ${t.name}`} className="rounded-xl p-2 text-[#B83A7A] hover:bg-[#B83A7A]/10"><Trash2 size={17} /></button>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                                    <span className="rounded-full bg-[#2B1A2D] px-3 py-1 font-semibold text-[#EFE4EC]">Lead: {t.leader?.name || "Not assigned"}</span>
                                    {(t.memberRoles || []).slice(0, 3).map((entry) => <span key={entry.employee?._id || entry.employee} className="rounded-full bg-white px-3 py-1 text-[#6B4A6C]">{entry.employee?.name || "Member"} · {entry.role}</span>)}
                                    {(t.memberRoles || []).length > 3 && <span className="text-[#7D557A]">+{t.memberRoles.length - 3} roles</span>}
                                </div>

                                <div className="mt-4 flex items-center">
                                    <div className="flex -space-x-2">
                                        {t.members.slice(0, 5).map((m) => <Initial key={m._id} name={m.name} />)}
                                        {t.members.length > 5 && <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#F3EAF1] bg-[#C89BC0] text-[11px] font-semibold text-[#1A0F1B]">+{t.members.length - 5}</span>}
                                    </div>
                                    <span className="ml-3 text-xs text-[#7D557A]">{t.members.length} {t.members.length === 1 ? "member" : "members"}</span>
                                </div>
                                {t.members.length > 0 && (
                                    <p className="mt-2 truncate text-xs text-[#7D557A]">{t.members.map((m) => m.name).join(", ")}</p>
                                )}

                                <div className="mt-4">
                                    <div className="mb-1.5 flex justify-between text-xs text-[#6B4A6C]">
                                        <span>{total === 0 ? "No tasks yet" : `${completed} of ${total} tasks done`}</span>
                                        <b>{pct}%</b>
                                    </div>
                                    <div className="h-2.5 rounded-full bg-white"><div className="h-full rounded-full bg-[#2B1A2D] transition-all" style={{ width: `${pct}%` }} /></div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </main>

            {/* CREATE / EDIT MODAL */}
            {form && (
                <Modal onClose={() => !saving && setForm(null)}>
                    <form onSubmit={save} noValidate>
                        <p className="text-xs font-semibold tracking-[3px] text-[#6B4A6C]">{form.id ? "EDIT TEAM" : "NEW TEAM"}</p>
                        <h2 className="mt-2 pr-8 text-2xl font-semibold">{form.id ? form.name || "Team" : "Create a team"}</h2>

                        <div className="mt-5 grid gap-4">
                            <div className="grid gap-2">
                                <label htmlFor="team-name" className="text-sm font-medium">Team name</label>
                                <input id="team-name" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Frontend Squad" className={inputCls} />
                            </div>
                            <div className="grid gap-2">
                                <label htmlFor="team-desc" className="text-sm font-medium">Description <span className="font-normal text-[#7D557A]">(optional)</span></label>
                                <textarea id="team-desc" rows={2} value={form.description} maxLength={200} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What does this team work on?" className={`${inputCls} h-auto resize-none py-2`} />
                            </div>

                            <div className="grid gap-2">
                                <label htmlFor="team-leader" className="text-sm font-medium">Team leader <span className="text-[#B83A7A]">*</span></label>
                                <select id="team-leader" value={form.leaderId} onChange={(e) => chooseLeader(e.target.value)} className={inputCls}>
                                    <option value="">Choose from selected members…</option>
                                    {employees.filter((e) => form.memberIds.includes(e._id)).map((e) => <option key={e._id} value={e._id}>{e.name} · {e.email}</option>)}
                                </select>
                                <p className="text-xs text-[#7D557A]">The leader is automatically included as a team member and receives a team leader notification.</p>
                            </div>

                            <div className="grid gap-2">
                                <div className="flex items-center">
                                    <span className="text-sm font-medium">Members <span className="font-normal text-[#7D557A]">({form.memberIds.length} selected)</span></span>
                                    <button type="button" onClick={selectAllShown} className="ml-auto text-xs font-semibold text-[#6B4A6C] underline">Select all</button>
                                    <button type="button" onClick={clearAll} className="ml-3 text-xs font-semibold text-[#6B4A6C] underline">Clear</button>
                                </div>
                                <input value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)} placeholder="Search employees…" className={inputCls} />
                                <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border border-[#D8C2D6] bg-white/70 p-2">
                                    {employees.length === 0 && (
                                        <p className="p-3 text-center text-sm text-[#7D557A]">No employees yet. <button type="button" onClick={() => navigate(PATHS.employees)} className="font-semibold underline">Add employees first</button>.</p>
                                    )}
                                    {employees.length > 0 && shownEmployees.length === 0 && <p className="p-3 text-center text-sm text-[#7D557A]">No match.</p>}
                                    {shownEmployees.map((e) => {
                                        const on = form.memberIds.includes(e._id)
                                        return (
                                            <div key={e._id} className={`flex flex-wrap items-center gap-3 rounded-xl px-3 py-2 transition ${on ? "bg-[#E3D1E1]" : "hover:bg-[#F3EAF1]"}`}>
                                                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                                                    <input type="checkbox" checked={on} onChange={() => toggleMember(e._id)} className="h-4 w-4 accent-[#6B4A6C]" />
                                                    <Initial name={e.name} className="h-7 w-7 text-[11px]" />
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-medium">{e.name}</span>
                                                        <span className="block truncate text-xs text-[#7D557A]">{e.email}</span>
                                                    </span>
                                                </label>
                                                {on && (form.leaderId === e._id
                                                    ? <span className="rounded-full bg-[#2B1A2D] px-3 py-1 text-xs font-semibold text-[#EFE4EC]">Team Leader</span>
                                                    : <input aria-label={`Role for ${e.name}`} value={form.roles[e._id] || ""} onChange={(ev) => setForm((f) => ({ ...f, roles: { ...f.roles, [e._id]: ev.target.value } }))} maxLength={60} placeholder="e.g. Frontend Developer" className="h-9 w-full rounded-lg border border-[#D8C2D6] bg-white px-3 text-xs outline-none focus:ring-2 focus:ring-[#C89BC0]/50 sm:w-52" />)}
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        </div>

                        {formError && <p className="mt-3 flex items-start gap-2 text-sm text-[#B83A7A]"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {formError}</p>}

                        <div className="mt-6 flex gap-3">
                            <Button type="submit" disabled={saving} className="h-11 flex-1 rounded-xl bg-[#2B1A2D] text-[#F7F1F6] hover:bg-[#6B4A6C] disabled:opacity-60">
                                {saving ? "Saving…" : form.id ? "Save changes" : "Create team"}
                            </Button>
                            <Button type="button" variant="outline" onClick={() => setForm(null)} disabled={saving} className="h-11 rounded-xl border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">Cancel</Button>
                        </div>
                        <p className="mt-3 text-xs text-[#7D557A]">Members receive a notification with their assigned role. Team chat is available in their employee workspace.</p>
                    </form>
                </Modal>
            )}

            {/* DELETE CONFIRM */}
            {deleting && (
                <Modal onClose={() => !deleteBusy && setDeleting(null)}>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#B83A7A]/15 text-[#B83A7A]"><Trash2 size={22} /></span>
                    <h2 className="mt-4 text-xl font-semibold">Delete this team?</h2>
                    <p className="mt-2 text-sm leading-6 text-[#6B4A6C]">
                        “{deleting.name}” will be removed. Its tasks are kept, they just lose the team label.
                    </p>
                    <div className="mt-6 flex gap-3">
                        <Button onClick={confirmDelete} disabled={deleteBusy} className="h-11 flex-1 rounded-xl bg-[#B83A7A] text-white hover:bg-[#9E2F67] disabled:opacity-60">{deleteBusy ? "Deleting..." : "Yes, delete"}</Button>
                        <Button variant="outline" onClick={() => setDeleting(null)} disabled={deleteBusy} className="h-11 rounded-xl border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">Cancel</Button>
                    </div>
                </Modal>
            )}
        </div>
    )
}
