// src/lib/auth.js  – one place for login session handling
export const API_URL = "https://pulseworks-ai-finalproject.onrender.com/api"

const KEYS = ["token", "user", "employeeName"]

const read = (key) => localStorage.getItem(key) ?? sessionStorage.getItem(key)

export const getToken = () => read("token")

export const getUser = () => {
    try {
        return JSON.parse(read("user") || "null")
    } catch {
        return null
    }
}

// where each role lands after login
export const homeFor = (role) => (role === "admin" ? "/dashboard" : "/employee-dashboard") // employees land on their dashboard first

export const clearSession = () => {
    KEYS.forEach((k) => {
        localStorage.removeItem(k)
        sessionStorage.removeItem(k)
    })
}

// call with the response of /api/auth/login or /api/auth/register  ({ token, user })
// remember = true  -> stays logged in after the browser closes (localStorage)
// remember = false -> logged out when the tab/browser closes (sessionStorage)
export const saveSession = ({ token, user }, remember = true) => {
    clearSession()
    const store = remember ? localStorage : sessionStorage
    store.setItem("token", token)
    store.setItem("user", JSON.stringify(user))
    if (user.role === "employee") store.setItem("employeeName", user.name)
}

// true when the JWT is missing, malformed or past its expiry time
export const isTokenExpired = (token = getToken()) => {
    if (!token) return true
    try {
        const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))
        return !payload.exp || payload.exp * 1000 < Date.now()
    } catch {
        return true
    }
}

// headers for every API call:  fetch(url, { headers: authHeaders({ "Content-Type": "application/json" }) })
export const authHeaders = (extra = {}) => {
    const token = getToken()
    return { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
}
