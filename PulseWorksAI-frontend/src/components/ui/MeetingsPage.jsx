import { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { CalendarDays, Clock3, Video, Users, FolderKanban, LogOut, Menu, ChevronLeft, RefreshCw, AlertCircle, CheckCircle2, ExternalLink, Link2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { API_URL, authHeaders, clearSession, getUser } from "@/lib/auth"
import ChatWidget from "@/components/ui/ChatWidget"

const PATHS = { admin: "/teams", employee: "/employee-teams", login: "/login" }
const inputCls = "h-11 w-full rounded-xl border border-[#D8C2D6] bg-white px-3 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"
const formatDateTime = (value) => new Date(value).toLocaleString(undefined, { weekday: "short", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })
const freshForm = () => ({ title: "", agenda: "", startsAt: "", durationMinutes: "30", targetType: "team", teamId: "", projectId: "", meetUrl: "" })

export default function MeetingsPage() {
    const navigate = useNavigate()
    const user = getUser()
    const isAdmin = user?.role === "admin"
    const [navOpen, setNavOpen] = useState(false)
    const [teams, setTeams] = useState([])
    const [projects, setProjects] = useState([])
    const [meetings, setMeetings] = useState([])
    const [form, setForm] = useState(freshForm)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")
    const [linkDrafts, setLinkDrafts] = useState({})
    const [savingLink, setSavingLink] = useState("")
    const [minimumStart, setMinimumStart] = useState("")
    const availableTeams = isAdmin ? teams : teams.filter((team) => team.myRole === "Team Leader")

    useEffect(() => {
        const timer = setTimeout(() => {
            setMinimumStart(new Date(Date.now() + 60000).toISOString().slice(0, 16))
        }, 0)
        return () => clearTimeout(timer)
    }, [])

    const logout = useCallback(() => { clearSession(); navigate(PATHS.login, { replace: true }) }, [navigate])
    const load = useCallback(async () => {
        setError("")
        try {
            const calls = [fetch(`${API_URL}/meetings`, { headers: authHeaders() }), fetch(`${API_URL}/teams${isAdmin ? "" : "/mine"}`, { headers: authHeaders() })]
            if (isAdmin) calls.push(fetch(`${API_URL}/projects`, { headers: authHeaders() }))
            const responses = await Promise.all(calls)
            if (responses.some((res) => res.status === 401)) return logout()
            const bodies = await Promise.all(responses.map((res) => res.json().catch(() => ({}))))
            if (!responses[0].ok) {
                const message = responses[0].status === 404
                    ? "The meetings API is missing. Copy the latest meetingController.js, meetingRoutes.js, meeting.js, and server.js to the backend, then restart it."
                    : bodies[0].error || `Could not load meetings (HTTP ${responses[0].status}). Check the backend console for its error.`
                throw new Error(message)
            }
            if (!responses[1].ok) throw new Error(bodies[1].error || "Could not load teams")
            setMeetings(bodies[0])
            setTeams(bodies[1])
            if (isAdmin) {
                if (!responses[2].ok) throw new Error(bodies[2].error || "Could not load projects")
                setProjects(bodies[2])
            }
            const leaderTeams = isAdmin ? bodies[1] : bodies[1].filter((team) => team.myRole === "Team Leader")
            setForm((previous) => ({ ...previous, teamId: previous.teamId || leaderTeams[0]?._id || "", projectId: previous.projectId || bodies[2]?.[0]?._id || "" }))
        } catch (e) {
            setError(e instanceof TypeError ? "Cannot reach the server. Is the backend running?" : e.message)
        } finally { setLoading(false) }
    }, [isAdmin, logout])
    useEffect(() => { load() }, [load])

    const set = (key, value) => setForm((current) => ({ ...current, [key]: value }))
    const schedule = async (event) => {
        event.preventDefault()
        setError(""); setNotice(""); setSaving(true)
        try {
            const payload = { ...form, startsAt: new Date(form.startsAt).toISOString(), durationMinutes: Number(form.durationMinutes) }
            const res = await fetch(`${API_URL}/meetings`, { method: "POST", headers: authHeaders({ "Content-Type": "application/json" }), body: JSON.stringify(payload) })
            if (res.status === 401) return logout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not schedule meeting")
            setMeetings((list) => [...list, body].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)))
            setNotice(`“${body.title}” is scheduled. Team members have been notified.`)
            setForm({ ...freshForm(), teamId: availableTeams[0]?._id || "", projectId: projects[0]?._id || "" })
        } catch (e) {
            setError(e instanceof TypeError ? "Choose a meeting date and time." : e.message)
        } finally { setSaving(false) }
    }

    const saveLink = async (meetingId) => {
        setSavingLink(meetingId); setError("")
        try {
            const res = await fetch(`${API_URL}/meetings/${meetingId}/meet-link`, { method: "PATCH", headers: authHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ meetUrl: linkDrafts[meetingId] || "" }) })
            if (res.status === 401) return logout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not save Meet link")
            setMeetings((list) => list.map((meeting) => meeting._id === body._id ? body : meeting))
            setNotice("Google Meet link saved and shared with the attendees.")
        } catch (e) { setError(e.message || "Could not save Meet link") }
        finally { setSavingLink("") }
    }

    const bg = { backgroundImage: "url(/background2.jpg), linear-gradient(180deg,#E6DCEF,#C7B3DC)" }
    return <div className="flex min-h-screen gap-3 bg-cover bg-fixed bg-center p-3 text-[#1F1220]" style={bg}>
        {navOpen && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setNavOpen(false)} />}
        <aside className={`fixed left-3 top-3 z-40 flex h-[calc(100vh-1.5rem)] flex-col rounded-3xl border border-white/10 bg-[#120A13]/95 p-3 text-[#EFE4EC] backdrop-blur-xl transition-all duration-300 md:sticky ${navOpen ? "w-60 translate-x-0" : "w-[72px] -translate-x-[120%] md:translate-x-0"}`}>
            <div className={`flex items-center ${navOpen ? "justify-between" : "justify-center"}`}>{navOpen ? <><span className="flex items-center gap-2 pl-1"><img src="/logo.png" alt="" className="h-9 w-9 object-contain" /><b>Pulse<span className="text-[#C89BC0]">Works-AI</span></b></span><button onClick={() => setNavOpen(false)} aria-label="Close menu"><ChevronLeft size={18} /></button></> : <button onClick={() => setNavOpen(true)} aria-label="Open menu"><Menu size={20} /></button>}</div>
            <nav className="mt-8"><button onClick={() => navigate(PATHS[isAdmin ? "admin" : "employee"])} className="flex w-full items-center gap-3 rounded-2xl p-3 text-sm text-[#EFE4EC]/70 hover:bg-white/10"><Users size={20} />{navOpen && (isAdmin ? "Teams" : "Team space")}</button><button className="flex w-full items-center gap-3 rounded-2xl bg-[#C89BC0] p-3 text-sm font-medium text-[#1A0F1B]"><CalendarDays size={20} />{navOpen && "Meetings"}</button></nav>
            <button onClick={logout} className="mt-auto flex items-center gap-3 rounded-2xl p-3 text-sm text-[#EFE4EC]/70 hover:bg-white/10"><LogOut size={20} />{navOpen && "Log out"}</button>
        </aside>
        <main className="min-w-0 flex-1 px-1 py-1 sm:px-3">
            <header className="mb-5 flex flex-wrap items-center gap-3"><button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button><div><h1 className="text-3xl font-semibold">Meetings</h1><p className="text-sm text-[#6B4A6C]">Plan a team session and share the Google Meet details</p></div><button onClick={load} className="ml-auto rounded-full border border-[#D8C2D6] bg-white px-4 py-3 text-sm hover:bg-[#F1E4EF]"><RefreshCw size={16} /></button></header>
            {notice && <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#2B1A2D] px-4 py-3 text-sm text-[#EFE4EC]"><CheckCircle2 size={18} className="text-[#C89BC0]" />{notice}</div>}
            {error && <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]"><AlertCircle size={18} />{error}</div>}
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(340px,0.8fr)_minmax(0,1.2fr)]">
                <form onSubmit={schedule} className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-5 shadow-xl shadow-[#6B4A6C]/10">
                    <div className="mb-5 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#C89BC0]"><Plus size={20} /></span><div><h2 className="font-semibold">Schedule a meeting</h2><p className="text-xs text-[#7D557A]">Select the people who should attend</p></div></div>
                    <div className="grid gap-4">
                        <label className="grid gap-2 text-sm font-medium">Meeting title *<input required maxLength={100} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Sprint planning" className={inputCls} /></label>
                        {isAdmin && <label className="grid gap-2 text-sm font-medium">Invite a team or project<select value={form.targetType} onChange={(e) => set("targetType", e.target.value)} className={inputCls}><option value="team">Team</option><option value="project">Project members</option></select></label>}
                        {form.targetType === "team" ? <label className="grid gap-2 text-sm font-medium">{isAdmin ? "Team" : "Team you lead"}<select required value={form.teamId} onChange={(e) => set("teamId", e.target.value)} className={inputCls}><option value="">Choose a team</option>{availableTeams.map((team) => <option key={team._id} value={team._id}>{team.name}{team.myRole ? ` · ${team.myRole}` : ""}</option>)}</select></label> : <label className="grid gap-2 text-sm font-medium">Project<select required value={form.projectId} onChange={(e) => set("projectId", e.target.value)} className={inputCls}><option value="">Choose a project</option>{projects.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}</select></label>}
                        <label className="grid gap-2 text-sm font-medium">Date and start time *<input required type="datetime-local" min={minimumStart} value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} className={inputCls} /></label>
                        <label className="grid gap-2 text-sm font-medium">Duration<select value={form.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} className={inputCls}>{[15, 30, 45, 60, 90, 120].map((mins) => <option key={mins} value={mins}>{mins} minutes</option>)}</select></label>
                        <label className="grid gap-2 text-sm font-medium">Agenda<textarea rows={3} maxLength={1000} value={form.agenda} onChange={(e) => set("agenda", e.target.value)} placeholder="Topics, preparation, or updates" className={`${inputCls} h-auto resize-none py-2`} /></label>
                        <label className="grid gap-2 text-sm font-medium">Google Meet link <span className="text-xs font-normal text-[#7D557A]">Optional. Create a scheduled link in Google Calendar, then paste it here.</span><input type="url" value={form.meetUrl} onChange={(e) => set("meetUrl", e.target.value)} placeholder="https://meet.google.com/…" className={inputCls} /></label>
                    </div>
                    <Button type="submit" disabled={saving || loading || (form.targetType === "team" ? !availableTeams.length : !projects.length)} className="mt-5 h-12 w-full rounded-xl bg-[#2B1A2D] font-semibold text-[#F7F1F6] hover:bg-[#6B4A6C] disabled:opacity-50">{saving ? "Scheduling…" : "Schedule and notify attendees"}</Button>
                    <p className="mt-3 text-xs leading-5 text-[#7D557A]">Opening the Calendar invite creates a prefilled event. Add Google Meet conferencing in Google Calendar, save it, then paste the generated Meet link above or on the meeting card to share it with attendees.</p>
                </form>
                <section className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-5 shadow-xl shadow-[#6B4A6C]/10"><div className="mb-4 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#C89BC0]"><CalendarDays size={19} /></span><div><h2 className="font-semibold">Scheduled meetings</h2><p className="text-xs text-[#7D557A]">{meetings.length} upcoming or past meetings</p></div></div>
                    {loading ? <p className="py-10 text-center text-sm text-[#7D557A]">Loading meetings…</p> : meetings.length === 0 ? <div className="rounded-2xl bg-white/70 px-4 py-12 text-center"><CalendarDays size={28} className="mx-auto text-[#C89BC0]" /><p className="mt-2 text-sm font-medium">No meetings scheduled</p></div> : <div className="space-y-3">{meetings.map((meeting) => <article key={meeting._id} className="rounded-2xl border border-[#E4D5E2] bg-white/80 p-4"><div className="flex flex-wrap items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E3D1E1] text-[#6B4A6C]"><Video size={18} /></span><div className="min-w-0 flex-1"><h3 className="font-semibold">{meeting.title}</h3><p className="mt-1 flex items-center gap-1.5 text-xs text-[#6B4A6C]"><Clock3 size={13} />{formatDateTime(meeting.startsAt)} · {meeting.durationMinutes} min</p><p className="mt-1 flex items-center gap-1.5 text-xs text-[#7D557A]">{meeting.team?.name ? <><Users size={13} />{meeting.team.name}</> : <><FolderKanban size={13} />{meeting.project?.name}</>} · hosted by {meeting.organizer?.name}</p></div></div>{meeting.agenda && <p className="mt-3 whitespace-pre-wrap text-sm leading-5 text-[#5C425D]">{meeting.agenda}</p>}<p className="mt-3 text-xs font-medium text-[#7D557A]">Attendees ({meeting.attendees?.length || 0}): {(meeting.attendees || []).map((attendee) => attendee.name).join(", ")}</p><div className="mt-4 flex flex-wrap gap-2"><a href={meeting.calendarUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2B1A2D] px-3 text-xs font-semibold text-[#F7F1F6] hover:bg-[#6B4A6C]"><ExternalLink size={14} />Open Google Calendar invite</a>{meeting.meetUrl && <a href={meeting.meetUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#D8C2D6] bg-white px-3 text-xs font-semibold text-[#1F1220]"><Video size={14} />Join Google Meet</a>}</div>{(isAdmin || String(meeting.organizer?._id) === String(user?.id)) && !meeting.meetUrl && <div className="mt-3 flex flex-wrap gap-2"><input type="url" placeholder="Paste the generated meet.google.com link" value={linkDrafts[meeting._id] || ""} onChange={(e) => setLinkDrafts((drafts) => ({ ...drafts, [meeting._id]: e.target.value }))} className={`${inputCls} min-w-[220px] flex-1`} /><button onClick={() => saveLink(meeting._id)} disabled={!linkDrafts[meeting._id] || savingLink === meeting._id} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#D8C2D6] bg-white px-3 text-xs font-semibold disabled:opacity-50"><Link2 size={14} />{savingLink === meeting._id ? "Saving…" : "Share Meet link"}</button></div>}</article>)}</div>}
                </section>
            </div>
        </main><ChatWidget />
    </div>
}
