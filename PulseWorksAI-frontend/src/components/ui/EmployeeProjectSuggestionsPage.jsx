import { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { LayoutDashboard, ListChecks, Users, FolderKanban, LogOut, Menu, ChevronLeft, Plus, Lightbulb, Eye, X, CheckCircle2, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { API_URL, authHeaders, clearSession } from "@/lib/auth"
import ChatWidget from "@/components/ui/ChatWidget"

const PATHS = { dashboard: "/employee-dashboard", tasks: "/employee-tasks", teams: "/employee-teams", projects: "/employee-projects", login: "/login" }
const nav = [["dashboard", "Dashboard", LayoutDashboard], ["tasks", "My tasks", ListChecks], ["teams", "Team space", Users], ["projects", "Project ideas", FolderKanban]]
const PRIORITIES = ["Low", "Medium", "High", "Critical"]
const inputCls = "h-11 w-full rounded-xl border border-[#D8C2D6] bg-white px-3 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"
const blank = { name: "", domain: "", description: "", clientOrStakeholder: "", priority: "Medium", startDate: "", dueDate: "", techStack: "", objectives: "" }

export default function EmployeeProjectSuggestionsPage() {
    const navigate = useNavigate()
    const [navOpen, setNavOpen] = useState(false)
    const [form, setForm] = useState(blank)
    const [suggestions, setSuggestions] = useState([])
    const [selected, setSelected] = useState(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")

    const logout = useCallback(() => { clearSession(); navigate(PATHS.login, { replace: true }) }, [navigate])
    const load = useCallback(async () => {
        try {
            const res = await fetch(`${API_URL}/project-suggestions`, { headers: authHeaders() })
            if (res.status === 401) return logout()
            const body = await res.json().catch(() => [])
            if (!res.ok) throw new Error(body.error || "Could not load your suggestions")
            setSuggestions(Array.isArray(body) ? body : [])
            setError("")
        } catch (e) {
            setError(e instanceof TypeError ? "Cannot reach the server. Is the backend running?" : e.message)
        } finally {
            setLoading(false)
        }
    }, [logout])
    useEffect(() => { load() }, [load])

    const set = (key, value) => setForm((previous) => ({ ...previous, [key]: value }))
    const submit = async (ev) => {
        ev.preventDefault()
        setError("")
        setNotice("")
        if (!form.name.trim() || !form.domain.trim()) return setError("Project name and domain are required.")
        setSaving(true)
        try {
            const payload = { ...form, name: form.name.trim(), domain: form.domain.trim(), techStack: form.techStack.split(",").map((item) => item.trim()).filter(Boolean) }
            const res = await fetch(`${API_URL}/project-suggestions`, { method: "POST", headers: authHeaders({ "Content-Type": "application/json" }), body: JSON.stringify(payload) })
            if (res.status === 401) return logout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(body.error || "Could not submit your idea")
            setSuggestions((list) => [body, ...list])
            setNotice("Your project idea has been sent to the admin for review.")
            setForm(blank)
        } catch (e) {
            setError(e instanceof TypeError ? "Cannot reach the server. Is the backend running?" : e.message)
        } finally {
            setSaving(false)
        }
    }
    const go = (key) => { navigate(PATHS[key] || PATHS.dashboard); setNavOpen(false) }
    const statusStyle = (status) => status === "Pending" ? "bg-[#F5E8C8] text-[#82621A]" : status === "Approved" ? "bg-[#DCEDE2] text-[#28633C]" : "bg-[#F2DFE5] text-[#9C3B58]"

    return (
        <div className="flex min-h-screen gap-3 bg-cover bg-fixed bg-center p-3 text-[#1F1220]" style={{ backgroundImage: "url(/background2.jpg), linear-gradient(180deg,#E6DCEF,#C7B3DC)" }}>
            {navOpen && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setNavOpen(false)} />}
            <aside className={`fixed left-3 top-3 z-40 flex h-[calc(100vh-1.5rem)] flex-col rounded-3xl border border-white/10 bg-[#120A13]/95 p-3 text-[#EFE4EC] backdrop-blur-xl transition-all duration-300 md:sticky ${navOpen ? "w-60 translate-x-0" : "w-[72px] -translate-x-[120%] md:translate-x-0"}`}>
                <div className={`flex items-center ${navOpen ? "justify-between" : "justify-center"}`}>
                    {navOpen ? <><span className="flex items-center gap-2 pl-1"><img src="/logo.png" alt="" className="h-9 w-9 object-contain" /><span className="font-bold">Pulse<span className="text-[#C89BC0]">Works-AI</span></span></span><button onClick={() => setNavOpen(false)} aria-label="Close menu" className="rounded-xl p-2 text-[#B898B6] hover:bg-white/10"><ChevronLeft size={18} /></button></> : <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl p-2.5 hover:bg-white/10"><Menu size={20} /></button>}
                </div>
                <nav className="mt-8 flex flex-col gap-2">{nav.map(([id, label, Icon]) => <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === "projects" ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}><Icon size={20} className="shrink-0" />{navOpen && label}</button>)}</nav>
                <button onClick={logout} title="Log out" className={`mt-auto flex items-center gap-3 rounded-2xl p-3 text-sm font-medium text-[#EFE4EC]/70 transition hover:bg-white/10 ${navOpen ? "" : "justify-center"}`}><LogOut size={20} className="shrink-0" />{navOpen && "Log out"}</button>
            </aside>
            <main className="min-w-0 flex-1 px-1 py-1 sm:px-3">
                <div className="mb-5 flex flex-wrap items-center gap-3"><button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button><div><h1 className="text-3xl font-semibold">Project ideas</h1><p className="text-sm text-[#6B4A6C]">Pitch an idea and track the admin’s review</p></div></div>
                {notice && <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#2B1A2D] px-4 py-3 text-sm text-[#EFE4EC]"><CheckCircle2 size={18} className="text-[#C89BC0]" />{notice}</div>}
                {error && <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]"><AlertCircle size={18} />{error}</div>}
                <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
                    <form onSubmit={submit} noValidate className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-6 shadow-xl shadow-[#6B4A6C]/10">
                        <div className="mb-5 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#C89BC0]"><Plus size={20} /></span><div><h2 className="font-semibold">Suggest a project</h2><p className="text-xs text-[#7D557A]">Describe the opportunity and the outcome you have in mind.</p></div></div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <label className="grid gap-2 text-sm font-medium">Project name *<input required value={form.name} maxLength={80} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Internal knowledge hub" className={inputCls} /></label>
                            <label className="grid gap-2 text-sm font-medium">Domain *<input required value={form.domain} maxLength={60} onChange={(e) => set("domain", e.target.value)} placeholder="e.g. Internal tools" className={inputCls} /></label>
                            <label className="grid gap-2 text-sm font-medium">Client or stakeholder<input value={form.clientOrStakeholder} maxLength={80} onChange={(e) => set("clientOrStakeholder", e.target.value)} placeholder="Optional" className={inputCls} /></label>
                            <label className="grid gap-2 text-sm font-medium">Priority<select value={form.priority} onChange={(e) => set("priority", e.target.value)} className={inputCls}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></label>
                            <label className="grid gap-2 text-sm font-medium">Proposed start date<input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputCls} /></label>
                            <label className="grid gap-2 text-sm font-medium">Proposed due date<input type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} className={inputCls} /></label>
                            <label className="grid gap-2 text-sm font-medium sm:col-span-2">Description<textarea rows={3} maxLength={500} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="What problem would this solve?" className={`${inputCls} h-auto resize-none py-2`} /></label>
                            <label className="grid gap-2 text-sm font-medium sm:col-span-2">Objectives<textarea rows={3} maxLength={500} value={form.objectives} onChange={(e) => set("objectives", e.target.value)} placeholder="What outcomes should the project deliver?" className={`${inputCls} h-auto resize-none py-2`} /></label>
                            <label className="grid gap-2 text-sm font-medium sm:col-span-2">Suggested tech stack <span className="-mt-1 text-xs font-normal text-[#7D557A]">Comma separated · optional</span><input value={form.techStack} onChange={(e) => set("techStack", e.target.value)} placeholder="React, Node.js, MongoDB" className={inputCls} /></label>
                        </div>
                        <Button type="submit" disabled={saving} className="mt-5 h-12 w-full rounded-xl bg-[#2B1A2D] font-semibold text-[#F7F1F6] hover:bg-[#6B4A6C] disabled:opacity-60">{saving ? "Sending idea…" : "Submit project idea"}</Button>
                    </form>
                    <section className="rounded-3xl border border-white/70 bg-[#F3EAF1]/90 p-5 shadow-xl shadow-[#6B4A6C]/10">
                        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2B1A2D] text-[#C89BC0]"><Lightbulb size={19} /></span><div><h2 className="font-semibold">My suggestions</h2><p className="text-xs text-[#7D557A]">{suggestions.length} submitted</p></div></div>
                        {loading ? <p className="py-12 text-center text-sm text-[#7D557A]">Loading suggestions…</p> : suggestions.length === 0 ? <div className="mt-4 rounded-2xl bg-white/70 px-4 py-10 text-center"><Lightbulb size={28} className="mx-auto text-[#C89BC0]" /><p className="mt-2 text-sm font-medium">Your ideas will appear here</p><p className="mt-1 text-xs text-[#7D557A]">After you submit, you can track the review status.</p></div> : <div className="mt-4 space-y-2">{suggestions.map((suggestion) => <button key={suggestion._id} type="button" onClick={() => setSelected(suggestion)} className="w-full rounded-2xl border border-transparent bg-white/80 p-4 text-left transition hover:border-[#C89BC0] hover:bg-white"><span className="flex items-start gap-3"><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{suggestion.name}</span><span className="mt-0.5 block text-xs text-[#7D557A]">{suggestion.domain}</span></span><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyle(suggestion.status)}`}>{suggestion.status}</span></span>{suggestion.reviewNote && <span className="mt-2 block line-clamp-2 text-xs text-[#6B4A6C]">{suggestion.reviewNote}</span>}<span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#6B4A6C]">View details <Eye size={13} /></span></button>)}</div>}
                    </section>
                </div>
            </main>
            {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setSelected(null)}><div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/70 bg-[#F3EAF1] p-6 shadow-2xl shadow-[#2B1A2D]/30" onClick={(e) => e.stopPropagation()}><button onClick={() => setSelected(null)} aria-label="Close details" className="absolute right-4 top-4 rounded-full p-2 text-[#6B4A6C] hover:bg-white/70"><X size={18} /></button><p className="text-xs font-semibold tracking-[3px] text-[#6B4A6C]">YOUR PROJECT IDEA</p><h2 className="mt-2 pr-8 text-2xl font-semibold">{selected.name}</h2><div className="mt-3 flex flex-wrap gap-2"><span className="rounded-full bg-white px-3 py-1 text-xs">{selected.domain}</span><span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(selected.status)}`}>{selected.status}</span><span className="rounded-full bg-white px-3 py-1 text-xs">{selected.priority} priority</span></div><div className="mt-5 space-y-3">{[["Description", selected.description], ["Objectives", selected.objectives], ["Client / stakeholder", selected.clientOrStakeholder], ["Tech stack", selected.techStack?.join(", ")], ["Review note", selected.reviewNote]].map(([label, value]) => <div key={label} className="rounded-2xl bg-white/80 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-[#7D557A]">{label}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{value || "Not provided"}</p></div>)}</div>{selected.project?.name && <p className="mt-4 text-sm font-medium text-[#28633C]">Approved as project: {selected.project.name}</p>}</div></div>}
            <ChatWidget />
        </div>
    )
}
