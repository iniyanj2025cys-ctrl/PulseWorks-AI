import { useCallback, useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { LayoutDashboard, ListChecks, Users, FolderKanban, LogOut, Menu, ChevronLeft, Send, MessageCircle, Crown, RefreshCw, AlertCircle, CalendarDays } from "lucide-react"
import { API_URL, authHeaders, clearSession, getUser } from "@/lib/auth"
import ChatWidget from "@/components/ui/ChatWidget"

const PATHS = { dashboard: "/employee-dashboard", tasks: "/employee-tasks", teams: "/employee-teams", projects: "/employee-projects", meetings: "/meetings", login: "/login" }
const nav = [["dashboard", "Dashboard", LayoutDashboard], ["tasks", "My tasks", ListChecks], ["teams", "Team space", Users], ["meetings", "Meetings", CalendarDays], ["projects", "Project ideas", FolderKanban]]
const inputCls = "h-11 w-full rounded-xl border border-[#D8C2D6] bg-white px-3 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"

const shortTime = (value) => value ? new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""

export default function EmployeeTeamsPage() {
    const navigate = useNavigate()
    const user = getUser()
    const [navOpen, setNavOpen] = useState(false)
    const [teams, setTeams] = useState([])
    const [teamId, setTeamId] = useState("")
    const [messages, setMessages] = useState([])
    const [draft, setDraft] = useState("")
    const [loading, setLoading] = useState(true)
    const [messagesLoading, setMessagesLoading] = useState(false)
    const [sending, setSending] = useState(false)
    const [error, setError] = useState("")
    const bottomRef = useRef(null)
    const selectedTeam = teams.find((team) => team._id === teamId)

    const logout = useCallback(() => { clearSession(); navigate(PATHS.login, { replace: true }) }, [navigate])
    const loadTeams = useCallback(async () => {
        try {
            const res = await fetch(`${API_URL}/teams/mine`, { headers: authHeaders() })
            if (res.status === 401) return logout()
            const body = await res.json().catch(() => [])
            if (!res.ok) throw new Error(body.error || "Could not load your teams")
            const list = Array.isArray(body) ? body : []
            setTeams(list)
            setTeamId((current) => list.some((team) => team._id === current) ? current : list[0]?._id || "")
            setError("")
        } catch (e) {
            setError(e instanceof TypeError ? "Cannot reach the server. Is the backend running?" : e.message)
        } finally {
            setLoading(false)
        }
    }, [logout])

    useEffect(() => { loadTeams() }, [loadTeams])

    useEffect(() => {
        if (!teamId) { setMessages([]); return undefined }
        let active = true
        const loadMessages = async (initial = false) => {
            if (initial) setMessagesLoading(true)
            try {
                const res = await fetch(`${API_URL}/messages/${teamId}`, { headers: authHeaders() })
                if (res.status === 401) return logout()
                const body = await res.json().catch(() => [])
                if (!res.ok) throw new Error(body.error || "Could not load team messages")
                if (active && Array.isArray(body)) setMessages(body)
            } catch (e) {
                if (active) setError(e instanceof TypeError ? "Cannot reach the server." : e.message)
            } finally {
                if (active && initial) setMessagesLoading(false)
            }
        }
        loadMessages(true)
        const timer = setInterval(() => loadMessages(false), 5000)
        return () => { active = false; clearInterval(timer) }
    }, [teamId, logout])

    useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }) }, [messages])

    const send = async (ev) => {
        ev.preventDefault()
        const text = draft.trim()
        if (!text || !teamId || sending) return
        setSending(true)
        setError("")
        try {
            const res = await fetch(`${API_URL}/messages/${teamId}`, {
                method: "POST",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ text }),
            })
            if (res.status === 401) return logout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not send message")
            setMessages((list) => list.some((message) => message._id === body._id) ? list : [...list, body])
            setDraft("")
        } catch (e) {
            setError(e instanceof TypeError ? "Cannot reach the server." : e.message)
        } finally {
            setSending(false)
        }
    }

    const roleOf = (personId) => {
        if (selectedTeam?.leader?._id === personId || selectedTeam?.leader === personId) return "Team Leader"
        return selectedTeam?.memberRoles?.find((entry) => (entry.employee?._id || entry.employee) === personId)?.role || "Team Member"
    }

    const go = (key) => { navigate(PATHS[key] || PATHS.dashboard); setNavOpen(false) }

    return (
        <div className="flex min-h-screen gap-3 bg-cover bg-fixed bg-center p-3 text-[#1F1220]" style={{ backgroundImage: "url(/background2.jpg), linear-gradient(180deg,#E6DCEF,#C7B3DC)" }}>
            {navOpen && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setNavOpen(false)} />}
            <aside className={`fixed left-3 top-3 z-40 flex h-[calc(100vh-1.5rem)] flex-col rounded-3xl border border-white/10 bg-[#120A13]/95 p-3 text-[#EFE4EC] backdrop-blur-xl transition-all duration-300 md:sticky ${navOpen ? "w-60 translate-x-0" : "w-[72px] -translate-x-[120%] md:translate-x-0"}`}>
                <div className={`flex items-center ${navOpen ? "justify-between" : "justify-center"}`}>
                    {navOpen ? <><span className="flex items-center gap-2 pl-1"><img src="/logo.png" alt="" className="h-9 w-9 object-contain" /><span className="font-bold">Pulse<span className="text-[#C89BC0]">Works-AI</span></span></span><button onClick={() => setNavOpen(false)} aria-label="Close menu" className="rounded-xl p-2 text-[#B898B6] hover:bg-white/10"><ChevronLeft size={18} /></button></> : <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl p-2.5 hover:bg-white/10"><Menu size={20} /></button>}
                </div>
                <nav className="mt-8 flex flex-col gap-2">{nav.map(([id, label, Icon]) => <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === "teams" ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}><Icon size={20} className="shrink-0" />{navOpen && label}</button>)}</nav>
                <button onClick={logout} title="Log out" className={`mt-auto flex items-center gap-3 rounded-2xl p-3 text-sm font-medium text-[#EFE4EC]/70 transition hover:bg-white/10 ${navOpen ? "" : "justify-center"}`}><LogOut size={20} className="shrink-0" />{navOpen && "Log out"}</button>
            </aside>

            <main className="min-w-0 flex-1 px-1 py-1 sm:px-3">
                <div className="mb-5 flex flex-wrap items-center gap-3">
                    <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button>
                    <div><h1 className="text-3xl font-semibold">Team space</h1><p className="text-sm text-[#6B4A6C]">Your role, teammates, and team conversation</p></div>
                    <button onClick={loadTeams} aria-label="Refresh teams" className="ml-auto rounded-full border border-[#D8C2D6] bg-white px-4 py-3 text-sm text-[#1F1220] hover:bg-[#F1E4EF]"><RefreshCw size={16} /></button>
                </div>
                {error && <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]"><AlertCircle size={18} />{error}</div>}
                {loading ? <p className="py-16 text-center text-[#7D557A]">Loading your teams…</p> : teams.length === 0 ? (
                    <div className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 py-16 text-center shadow-xl shadow-[#6B4A6C]/10"><Users size={34} className="mx-auto text-[#C89BC0]" /><h2 className="mt-3 text-lg font-semibold">You haven’t joined a team yet</h2><p className="mt-1 text-sm text-[#7D557A]">When an admin adds you, your team role and shared conversation will appear here.</p></div>
                ) : (
                    <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
                        <section className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-4 shadow-xl shadow-[#6B4A6C]/10">
                            <div className="mb-3 flex items-center gap-2"><Users size={18} className="text-[#6B4A6C]" /><h2 className="font-semibold">My teams</h2><span className="ml-auto rounded-full bg-[#2B1A2D] px-2.5 py-0.5 text-xs font-medium text-[#C89BC0]">{teams.length}</span></div>
                            <div className="space-y-2">{teams.map((team) => <button key={team._id} onClick={() => setTeamId(team._id)} className={`w-full rounded-2xl border p-3 text-left transition ${teamId === team._id ? "border-[#8A5F88] bg-[#E3D1E1]" : "border-transparent bg-white/70 hover:bg-white"}`}><span className="block truncate text-sm font-semibold">{team.name}</span><span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#2B1A2D] px-2.5 py-1 text-[11px] font-semibold text-[#EFE4EC]"><Crown size={12} />{team.myRole || "Team Member"}</span></button>)}</div>
                        </section>
                        {selectedTeam && <section className="grid min-h-[620px] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)]">
                            <div className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-5 shadow-xl shadow-[#6B4A6C]/10">
                                <div className="flex items-start gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2B1A2D] text-[#C89BC0]"><Users size={20} /></span><div className="min-w-0 flex-1"><h2 className="truncate text-xl font-semibold">{selectedTeam.name}</h2><p className="text-sm text-[#6B4A6C]">{selectedTeam.description || "Your team workspace"}</p></div></div>
                                <div className="mt-5 rounded-2xl bg-[#2B1A2D] p-4 text-[#EFE4EC]"><p className="text-xs font-semibold uppercase tracking-wider text-[#C89BC0]">Your role</p><p className="mt-1 text-lg font-semibold">{selectedTeam.myRole || "Team Member"}</p><p className="mt-1 text-xs text-[#EFE4EC]/70">Assigned by your workspace admin</p></div>
                                <div className="mt-5"><div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Team members</h3><span className="text-xs text-[#7D557A]">{selectedTeam.members?.length || 0} people</span></div><div className="space-y-2">{(selectedTeam.members || []).map((member) => { const isLeader = (selectedTeam.leader?._id || selectedTeam.leader) === member._id; return <div key={member._id} className="flex items-center gap-3 rounded-2xl bg-white/80 px-3 py-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E3D1E1] text-sm font-semibold text-[#2B1A2D]">{(member.name || "?")[0].toUpperCase()}</span><span className="min-w-0 flex-1 truncate text-sm font-medium">{member.name}{member.name === user?.name ? " (you)" : ""}</span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${isLeader ? "bg-[#2B1A2D] text-[#EFE4EC]" : "bg-[#E3D1E1] text-[#6B4A6C]"}`}>{roleOf(member._id)}</span></div> })}</div></div>
                            </div>
                            <div className="flex min-h-[620px] flex-col overflow-hidden rounded-3xl border border-white/70 bg-[#F3EAF1]/90 shadow-xl shadow-[#6B4A6C]/10">
                                <div className="flex items-center gap-3 bg-[#2B1A2D] px-4 py-4 text-[#EFE4EC]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C89BC0] text-[#1A0F1B]"><MessageCircle size={18} /></span><div><h2 className="text-sm font-semibold">{selectedTeam.name} conversation</h2><p className="text-xs text-[#C89BC0]">Shared with your team</p></div></div>
                                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                                    {messagesLoading && <p className="py-8 text-center text-sm text-[#7D557A]">Loading conversation…</p>}
                                    {!messagesLoading && messages.length === 0 && <div className="py-12 text-center"><MessageCircle size={28} className="mx-auto text-[#C89BC0]" /><p className="mt-2 text-sm font-medium">Start the conversation</p><p className="mt-1 text-xs text-[#7D557A]">Share a question, update, or handoff with your teammates.</p></div>}
                                    {messages.map((message) => { const mine = message.senderName === user?.name; return <div key={message._id} className={`flex ${mine ? "justify-end" : "justify-start"}`}><div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${mine ? "bg-[#2B1A2D] text-[#F7F1F6]" : "bg-white text-[#1F1220]"}`}><div className={`mb-1 flex flex-wrap items-center gap-x-2 text-[10px] ${mine ? "text-[#C89BC0]" : "text-[#7D557A]"}`}><span className="font-semibold">{mine ? "You" : message.senderName}</span><span>{message.senderRole}</span><span>{shortTime(message.createdAt)}</span></div><p className="whitespace-pre-wrap break-words text-sm leading-5">{message.text}</p></div></div> })}
                                    <div ref={bottomRef} />
                                </div>
                                <form onSubmit={send} className="flex items-center gap-2 border-t border-[#D8C2D6] bg-white/70 p-3"><input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="Message your team…" className={inputCls} /><button type="submit" disabled={!draft.trim() || sending} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#F7F1F6] transition hover:bg-[#6B4A6C] disabled:opacity-50"><Send size={17} /></button></form>
                            </div>
                        </section>}
                    </div>
                )}
            </main>
            <ChatWidget />
        </div>
    )
}
