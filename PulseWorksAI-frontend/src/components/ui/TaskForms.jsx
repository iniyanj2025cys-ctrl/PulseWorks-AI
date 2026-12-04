import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { useForm } from "react-hook-form"
import {
    LayoutDashboard, ListChecks, ClipboardPlus, LogOut, Menu, ChevronLeft,
    CheckCircle2, RotateCcw, Plus, Save, X, AlertCircle
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/*
  Install once:  npm install react-hook-form

  Put these in /public:  logo.png, background2.jpg, task_form.jpg

  Modes (no App.jsx change needed):
    /taskform             -> create a task
    /taskform?edit=<id>   -> edit that task (loaded from the backend)

  Optional props still override the built-in behaviour:
    taskId, onNavigate(id), onLogout(), onSaved(task)
*/

const API_URL = "http://localhost:3000/api"
const REDIRECT_DELAY = 900 // ms before going to the task list after saving (set 0 to go instantly)

// where each sidebar id goes (matches the routes in App.jsx)
const PATHS = {
    dashboard: "/dashboard",
    tasks: "/task-management",
    create: "/taskform",
    employeeDashboard: "/employee-dashboard",
    employee: "/employee",
    login: "/login",
}

const FALLBACK_EMPLOYEES = ["Iniya", "Rohith", "Meera", "Arjun"]
const PRIORITIES = ["Low", "Medium", "High"]
const STATUSES = ["Pending", "In Progress", "Completed"]

const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const today = fmt(new Date())

const DEFAULTS = {
    title: "",
    description: "",
    assignedEmployee: "",
    priority: "Medium",
    dueDate: "",
    status: "Pending"
}

const inputCls = "h-12 w-full rounded-xl border border-[#D8C2D6] bg-white px-4 text-sm text-[#1F1220] outline-none placeholder:text-[#7D557A]/50 focus:border-[#8A5F88] focus:ring-2 focus:ring-[#C89BC0]/50"
const errCls = "text-xs font-medium text-[#B83A7A]"

const nav = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["tasks", "Task management", ListChecks],
    ["create", "Create task", ClipboardPlus]
]

// token saved by the login page
const getToken = () => {
    try {
        return localStorage.getItem("token") || sessionStorage.getItem("token")
    } catch {
        return null
    }
}
const authHeaders = (extra = {}) => {
    const token = getToken()
    return { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
}

// turn a task from the API into form values
const toFormValues = (t) => ({
    title: t.title ?? "",
    description: t.description ?? "",
    assignedEmployee: t.assignedEmployee ?? "",
    priority: t.priority ?? "Medium",
    dueDate: t.dueDate ? String(t.dueDate).slice(0, 10) : "",
    status: t.status ?? "Pending"
})

export default function TaskFormPage({ taskId: taskIdProp, onNavigate, onLogout, onSaved }) {
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()

    // edit mode when the URL has ?edit=<id> (or a taskId prop is passed)
    const taskId = taskIdProp || searchParams.get("edit")
    const isEdit = Boolean(taskId)

    // built-in navigation (props override these if a parent passes them)
    const goTo = onNavigate ?? ((id) => navigate(PATHS[id] || "/dashboard"))
    const handleLogout = onLogout ?? (() => {
        localStorage.clear()
        sessionStorage.clear()
        navigate("/login", { replace: true })
    })

    const [navOpen, setNavOpen] = useState(false)
    const [notice, setNotice] = useState("")
    const [serverError, setServerError] = useState("")
    const [employees, setEmployees] = useState(FALLBACK_EMPLOYEES)
    const [loadedValues, setLoadedValues] = useState(null) // the task as last loaded/saved (edit mode)
    const [loadingTask, setLoadingTask] = useState(false)
    const redirectTimer = useRef(null)

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting }
    } = useForm({ defaultValues: DEFAULTS })

    // clear a pending redirect if the page is left early
    useEffect(() => () => clearTimeout(redirectTimer.current), [])

    // make sure the currently assigned person is always in the dropdown
    const employeeOptions = useMemo(() => {
        const a = loadedValues?.assignedEmployee
        return a && !employees.includes(a) ? [...employees, a] : employees
    }, [employees, loadedValues])

    // load employees from the backend for the dropdown
    useEffect(() => {
        const loadEmployees = async () => {
            try {
                const res = await fetch(`${API_URL}/employees`, { headers: authHeaders() })
                if (!res.ok) throw new Error("Failed to load employees")
                const data = await res.json()
                if (Array.isArray(data) && data.length > 0) {
                    setEmployees(data.map((e) => e.name))
                }
            } catch (error) {
                console.error("Error loading employees, using fallback list:", error)
            }
        }
        loadEmployees()
    }, [])

    // EDIT MODE: fetch the task and fill the form
    useEffect(() => {
        setNotice("")
        setServerError("")

        if (!taskId) {
            setLoadedValues(null)
            reset(DEFAULTS)
            return
        }

        let cancelled = false
        const loadTask = async () => {
            setLoadingTask(true)
            try {
                const res = await fetch(`${API_URL}/tasks/${taskId}`, { headers: authHeaders() })
                if (res.status === 401) return handleLogout()
                const body = await res.json().catch(() => ({}))
                if (!res.ok) throw new Error(body.error || "Failed to load task")
                if (!cancelled) setLoadedValues(toFormValues(body))
            } catch (error) {
                console.error("Error loading task:", error)
                if (!cancelled) setServerError(error.message || "Could not load this task")
            } finally {
                if (!cancelled) setLoadingTask(false)
            }
        }
        loadTask()
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [taskId])

    // fill the form once the task is loaded (runs after the dropdown has the assigned employee)
    useEffect(() => {
        if (loadedValues) reset(loadedValues)
    }, [loadedValues, reset])

    // runs only when every field is valid
    const onSubmit = async (data) => {
        setServerError("")
        setNotice("")
        try {
            const res = await fetch(isEdit ? `${API_URL}/tasks/${taskId}` : `${API_URL}/tasks`, {
                method: isEdit ? "PUT" : "POST",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify(data)
            })
            if (res.status === 401) return handleLogout()
            const body = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(body.error || `Failed to ${isEdit ? "update" : "create"} task`)
            }

            const title = body.title || data.title
            if (isEdit) {
                setLoadedValues(toFormValues(body)) // Reset now returns to the saved version
            } else {
                reset(DEFAULTS)
            }
            setNotice(`“${title}” ${isEdit ? "updated" : "created"}. Taking you to the task list…`)
            onSaved?.(body)

            // go to the task list, where the new/updated task is shown
            redirectTimer.current = setTimeout(() => goTo("tasks"), REDIRECT_DELAY)
        } catch (error) {
            console.error("Error saving task:", error)
            setServerError(error.message || "Something went wrong. Please try again.")
        }
    }

    const handleReset = () => {
        reset(isEdit && loadedValues ? loadedValues : DEFAULTS)
        setNotice("")
        setServerError("")
    }

    const go = (id) => { goTo(id); setNavOpen(false) }
    const activeNav = isEdit ? "tasks" : "create"

    return (
        <div className="flex min-h-screen gap-3 bg-cover bg-fixed bg-center p-3 text-[#1F1220]" style={{ backgroundImage: "url(/background2.jpg), linear-gradient(180deg,#E6DCEF,#C7B3DC)" }}>

            {navOpen && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setNavOpen(false)} />}

            {/* SIDEBAR: icon rail that opens on click */}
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
                        <button key={id} onClick={() => go(id)} title={label} className={`flex items-center gap-3 rounded-2xl p-3 text-sm font-medium transition ${navOpen ? "" : "justify-center"} ${id === activeNav ? "bg-[#C89BC0] text-[#1A0F1B]" : "text-[#EFE4EC]/70 hover:bg-white/10"}`}>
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

                <div className="mb-5 flex items-center gap-3">
                    <button onClick={() => setNavOpen(true)} aria-label="Open menu" className="rounded-xl border border-white/70 bg-white/60 p-2.5 md:hidden"><Menu size={18} /></button>
                    <div>
                        <h1 className="text-3xl font-semibold">{isEdit ? "Edit Task" : "Create New Task"}</h1>
                        <p className="text-sm text-[#6B4A6C]">
                            {isEdit ? "Update the details and save your changes" : "Fill in the details and assign it to a teammate"}
                        </p>
                    </div>
                </div>

                <div className="grid gap-3 lg:grid-cols-[1.1fr_1fr]">

                    {/* FORM (left) */}
                    <form onSubmit={handleSubmit(onSubmit)} noValidate className="rounded-3xl border border-white/70 bg-[#F3EAF1]/95 p-6 shadow-xl shadow-[#6B4A6C]/15 sm:p-8">

                        {loadingTask && (
                            <div className="mb-5 rounded-xl bg-white/70 px-4 py-3 text-sm text-[#6B4A6C]">Loading task…</div>
                        )}

                        {notice && (
                            <div className="mb-5 flex items-center gap-2 rounded-xl bg-[#2B1A2D] px-4 py-3 text-sm text-[#EFE4EC]">
                                <CheckCircle2 size={18} className="text-[#C89BC0]" />
                                {notice}
                            </div>
                        )}

                        {serverError && (
                            <div className="mb-5 flex items-center gap-2 rounded-xl border border-[#B83A7A]/30 bg-[#B83A7A]/10 px-4 py-3 text-sm text-[#B83A7A]">
                                <AlertCircle size={18} className="shrink-0" />
                                {serverError}
                            </div>
                        )}

                        <div className="flex flex-col gap-5">

                            {/* TITLE */}
                            <div className="grid gap-2">
                                <Label htmlFor="title" className="text-[#1F1220]">Task Title</Label>
                                <Input
                                    id="title"
                                    type="text"
                                    placeholder="Enter the task name"
                                    className={inputCls}
                                    {...register("title", {
                                        required: "Task title is required",
                                        minLength: { value: 3, message: "Use at least 3 characters" }
                                    })}
                                />
                                {errors.title && <p className={errCls}>{errors.title.message}</p>}
                            </div>

                            {/* DESCRIPTION */}
                            <div className="grid gap-2">
                                <Label htmlFor="description" className="text-[#1F1220]">Description</Label>
                                <textarea
                                    id="description"
                                    rows={4}
                                    placeholder="Write a brief description of the task"
                                    className={`${inputCls} h-auto resize-none py-3`}
                                    {...register("description", {
                                        required: "Description is required",
                                        maxLength: { value: 300, message: "Keep it under 300 characters" }
                                    })}
                                />
                                {errors.description && <p className={errCls}>{errors.description.message}</p>}
                            </div>

                            <div className="grid gap-5 sm:grid-cols-2">

                                {/* ASSIGNED EMPLOYEE */}
                                <div className="grid gap-2">
                                    <Label htmlFor="assignedEmployee" className="text-[#1F1220]">Assigned Employee</Label>
                                    <select id="assignedEmployee" className={inputCls} {...register("assignedEmployee", { required: "Please select an employee" })}>
                                        <option value="">Select employee</option>
                                        {employeeOptions.map((e) => <option key={e} value={e}>{e}</option>)}
                                    </select>
                                    {errors.assignedEmployee && <p className={errCls}>{errors.assignedEmployee.message}</p>}
                                </div>

                                {/* DUE DATE */}
                                <div className="grid gap-2">
                                    <Label htmlFor="dueDate" className="text-[#1F1220]">Due Date</Label>
                                    <input
                                        id="dueDate"
                                        type="date"
                                        min={isEdit ? undefined : today}
                                        className={inputCls}
                                        {...register("dueDate", {
                                            required: "Due date is required",
                                            // when editing, keep the saved date even if it's already past
                                            validate: (v) =>
                                                (isEdit && v === loadedValues?.dueDate) || v >= today || "Due date can't be in the past"
                                        })}
                                    />
                                    {errors.dueDate && <p className={errCls}>{errors.dueDate.message}</p>}
                                </div>
                            </div>

                            {/* PRIORITY (radio buttons) */}
                            <div className="grid gap-2">
                                <Label className="text-[#1F1220]">Priority</Label>
                                <div className="grid grid-cols-3 gap-2">
                                    {PRIORITIES.map((p) => (
                                        <label key={p} className="cursor-pointer">
                                            <input type="radio" value={p} className="peer sr-only" {...register("priority", { required: true })} />
                                            <span className="flex h-12 items-center justify-center rounded-xl border border-[#D8C2D6] bg-white text-sm font-medium text-[#6B4A6C] transition peer-checked:border-[#2B1A2D] peer-checked:bg-[#2B1A2D] peer-checked:text-[#EFE4EC] peer-focus-visible:ring-2 peer-focus-visible:ring-[#C89BC0]">{p}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* STATUS */}
                            <div className="grid gap-2">
                                <Label htmlFor="status" className="text-[#1F1220]">Task Status</Label>
                                <select id="status" className={inputCls} {...register("status", { required: "Please select a status" })}>
                                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                                {errors.status && <p className={errCls}>{errors.status.message}</p>}
                            </div>

                            {/* BUTTONS */}
                            <div className="mt-1 flex flex-wrap gap-3">
                                <Button type="submit" disabled={isSubmitting || loadingTask} className="h-12 flex-1 rounded-xl bg-[#2B1A2D] font-medium text-[#F7F1F6] shadow-lg shadow-[#2B1A2D]/20 transition hover:bg-[#6B4A6C] disabled:opacity-60">
                                    {isEdit ? <Save size={18} /> : <Plus size={18} />}
                                    {isSubmitting
                                        ? (isEdit ? "Saving..." : "Creating...")
                                        : (isEdit ? "Save Changes" : "Create Task")}
                                </Button>
                                <Button type="button" variant="outline" onClick={handleReset} className="h-12 rounded-xl border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                                    <RotateCcw size={16} /> Reset
                                </Button>
                                {isEdit && (
                                    <Button type="button" variant="outline" onClick={() => go("tasks")} className="h-12 rounded-xl border-[#D8C2D6] bg-white px-5 text-[#1F1220] hover:bg-[#F1E4EF] hover:text-[#1F1220]">
                                        <X size={16} /> Cancel
                                    </Button>
                                )}
                            </div>
                        </div>
                    </form>

                    {/* PICTURE (right) */}
                    <div className="relative hidden min-h-[560px] overflow-hidden rounded-3xl border border-white/70 shadow-xl shadow-[#6B4A6C]/15 lg:block">
                        <img src="/task_form.jpg" alt="Planning a task" className="absolute inset-0 h-full w-full object-cover" />
                        <div className="absolute inset-x-5 bottom-5 rounded-2xl border border-white/70 bg-white/70 p-5 backdrop-blur-xl">
                            <p className="text-xs font-semibold tracking-[3px] text-[#6B4A6C]">PLAN IT. ASSIGN IT. TRACK IT.</p>
                            <p className="mt-2 text-xl font-semibold leading-snug text-[#1F1220]">Clear tasks keep the whole team moving in the same direction.</p>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    )
}