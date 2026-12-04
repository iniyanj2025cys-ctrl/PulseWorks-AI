import { Navigate, useLocation } from "react-router-dom"
import { clearSession, getToken, getUser, homeFor, isTokenExpired } from "@/lib/auth"

/*
  Usage in App.jsx:
    <Route path="/dashboard" element={<ProtectedRoute roles={["admin"]}><Dashboard /></ProtectedRoute>} />
    <Route path="/employee-tasks" element={<ProtectedRoute roles={["employee"]}><EmployeeTasksPage /></ProtectedRoute>} />

  - not logged in / token expired  -> /login
  - logged in with the wrong role  -> that role's own home page
*/
export default function ProtectedRoute({ roles, children }) {
    const location = useLocation()
    const token = getToken()
    const user = getUser()

    if (!token || !user || isTokenExpired(token)) {
        clearSession()
        return <Navigate to="/login" replace state={{ from: location }} />
    }
    if (roles && !roles.includes(user.role)) {
        return <Navigate to={homeFor(user.role)} replace />
    }
    return children
}
