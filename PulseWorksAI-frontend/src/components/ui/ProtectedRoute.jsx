import { Navigate, useLocation } from "react-router-dom"
import { clearSession, getToken, getUser, homeFor, isTokenExpired } from "@/lib/auth"

/*
  Usage in App.jsx:
    <Route path="/dashboard" element={<ProtectedRoute roles={["admin"]}><Dashboard /></ProtectedRoute>} />
    <Route path="/employee-tasks" element={<ProtectedRoute roles={["employee"]}><EmployeeTasksPage /></ProtectedRoute>} />

  - not logged in / token expired  -> /login
  - logged in with the wrong role  -> that role's own home page

  NEVER wrap /login or /register in ProtectedRoute (they must stay public).
  The guards below stop a redirect loop even if that happens by mistake.
*/
const PUBLIC_PATHS = ["/login", "/register"]

export default function ProtectedRoute({ roles, children }) {
  const location = useLocation()
  const token = getToken()
  const user = getUser()

  // a public page was wrapped by mistake -> just show it instead of redirecting to itself
  if (PUBLIC_PATHS.includes(location.pathname)) return children

  if (!token || !user || isTokenExpired(token)) {
    clearSession()
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (roles && !roles.includes(user.role)) {
    const home = homeFor(user.role)
    // this role's own home is also blocked -> stop here instead of looping
    if (location.pathname === home) {
      return (
        <div className="flex min-h-screen items-center justify-center p-6 text-center">
          <p className="max-w-sm text-sm text-[#6B4A6C]">
            Your account ({user.role}) is not allowed to open <b>{home}</b>. Check the
            <code> roles </code> on this route in App.jsx.
          </p>
        </div>
      )
    }
    return <Navigate to={home} replace />
  }
  return children
}
