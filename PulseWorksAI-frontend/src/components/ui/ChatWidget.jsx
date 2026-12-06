import { useEffect, useRef, useState } from "react"
import { MessageCircle, Send, Sparkles, X, Trash2 } from "lucide-react"
import { API_URL, authHeaders, getUser } from "@/lib/auth"

/*
  AI ASSISTANT (floating chat button, bottom-right)

  Backend route used:
    POST /api/ai/chat   { messages: [{ role: "user" | "assistant", content }] }  ->  { reply }

  The server decides what the assistant may see: an admin gets every task,
  an employee only their own. The AI key never reaches the browser.

  Use it inside any logged-in page:   <ChatWidget />
*/

const SUGGESTIONS = {
    admin: [
        "Which tasks are overdue?",
        "Which employees have the most pending work?",
        "Which tasks have no final report yet?",
    ],
    employee: [
        "What is due this week?",
        "Which of my tasks are high priority?",
        "Which tasks still need a final report?",
    ],
}

export default function ChatWidget() {
    const role = getUser()?.role === "admin" ? "admin" : "employee"

    const [open, setOpen] = useState(false)
    const [messages, setMessages] = useState([])   // { role, content }
    const [input, setInput] = useState("")
    const [sending, setSending] = useState(false)
    const [error, setError] = useState("")
    const endRef = useRef(null)

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: "smooth" })
    }, [messages, sending, open])

    const send = async (text) => {
        const content = (text ?? input).trim()
        if (!content || sending) return

        const next = [...messages, { role: "user", content }]
        setMessages(next)
        setInput("")
        setError("")
        setSending(true)

        try {
            const res = await fetch(`${API_URL}/ai/chat`, {
                method: "POST",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ messages: next.slice(-10) }),
            })
            const body = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(
                    res.status === 401
                        ? "Your session has expired. Please log in again."
                        : body.error || "The assistant could not answer."
                )
            }
            setMessages((m) => [...m, { role: "assistant", content: body.reply }])
        } catch (e) {
            console.error("Chat error:", e)
            setError(e instanceof TypeError ? "Cannot reach the server." : e.message)
        } finally {
            setSending(false)
        }
    }

    const clear = () => {
        setMessages([])
        setError("")
    }

    return (
        <>
            {/* PANEL */}
            {open && (
                <div className="fixed bottom-24 right-4 z-50 flex h-[min(560px,calc(100vh-8rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-white/70 bg-[#F3EAF1] shadow-2xl shadow-[#2B1A2D]/30 sm:right-6">

                    {/* header */}
                    <div className="flex items-center gap-3 bg-[#2B1A2D] px-4 py-3 text-[#EFE4EC]">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C89BC0] text-[#1A0F1B]"><Sparkles size={18} /></span>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold">PulseWorks Assistant</p>
                            <p className="truncate text-xs text-[#C89BC0]">Ask about {role === "admin" ? "your team's tasks" : "your tasks"}</p>
                        </div>
                        {messages.length > 0 && (
                            <button onClick={clear} aria-label="Clear chat" title="Clear chat" className="rounded-full p-2 hover:bg-white/10"><Trash2 size={16} /></button>
                        )}
                        <button onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-full p-2 hover:bg-white/10"><X size={18} /></button>
                    </div>

                    {/* messages */}
                    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                        {messages.length === 0 && (
                            <div>
                                <p className="text-sm text-[#6B4A6C]">Hi! I can answer questions about your tasks. Try one of these:</p>
                                <div className="mt-3 flex flex-col gap-2">
                                    {SUGGESTIONS[role].map((s) => (
                                        <button key={s} onClick={() => send(s)} className="rounded-2xl border border-[#D8C2D6] bg-white px-4 py-2.5 text-left text-sm text-[#1F1220] transition hover:bg-[#F1E4EF]">
                                            {s}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {messages.map((m, i) => (
                            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                                <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-6 ${m.role === "user" ? "bg-[#2B1A2D] text-[#F7F1F6]" : "bg-white text-[#1F1220]"}`}>
                                    {m.content}
                                </p>
                            </div>
                        ))}

                        {sending && (
                            <div className="flex justify-start">
                                <p className="rounded-2xl bg-white px-4 py-2.5 text-sm text-[#7D557A]">Thinking…</p>
                            </div>
                        )}

                        {error && (
                            <p className="rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-3 py-2 text-xs text-[#B83A7A]">{error}</p>
                        )}
                        <div ref={endRef} />
                    </div>

                    {/* input */}
                    <form
                        onSubmit={(e) => { e.preventDefault(); send() }}
                        className="flex items-center gap-2 border-t border-[#D8C2D6] bg-white/70 p-3"
                    >
                        <input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            maxLength={1000}
                            placeholder="Ask something…"
                            className="h-11 min-w-0 flex-1 rounded-full border border-[#D8C2D6] bg-white px-4 text-sm outline-none placeholder:text-[#7D557A]/60 focus:ring-2 focus:ring-[#C89BC0]/50"
                        />
                        <button
                            type="submit"
                            disabled={!input.trim() || sending}
                            aria-label="Send"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2B1A2D] text-[#F7F1F6] transition hover:bg-[#6B4A6C] disabled:opacity-50"
                        >
                            <Send size={17} />
                        </button>
                    </form>
                </div>
            )}

            {/* FLOATING BUTTON */}
            <button
                onClick={() => setOpen((o) => !o)}
                aria-label={open ? "Close assistant" : "Open assistant"}
                className="fixed bottom-5 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#2B1A2D] text-[#F7F1F6] shadow-xl shadow-[#2B1A2D]/30 transition hover:scale-105 hover:bg-[#6B4A6C] sm:right-6"
            >
                {open ? <X size={22} /> : <MessageCircle size={24} />}
            </button>
        </>
    )
}
