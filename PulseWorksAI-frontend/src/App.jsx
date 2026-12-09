import { useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'
import CardDemo from './components/ui/cardcom'
import EmployeeDashboard from './components/ui/EmployeeDashboard'


import RegisterDemo from './components/ui/registerpage'

import { Routes, Route } from "react-router-dom"
import LandingPage from "./components/ui/landingpage"
import DashboardPage from './components/ui/Dashboard'
import TaskFormPage from './components/ui/TaskForms'
import Employee from './components/ui/Employee'
import TaskManagementPage from './components/ui/TaskManagementPage'
import EmployeeTasksPage from './components/ui/EmployeeTasksPage'
import TeamsPage from './components/ui/teamsPage'
import EmployeeTeamsPage from './components/ui/EmployeeTeamsPage'
import EmployeeProjectSuggestionsPage from './components/ui/EmployeeProjectSuggestionsPage'
import MeetingsPage from './components/ui/MeetingsPage'
import ProtectedRoute from "./components/ui/ProtectedRoute"

import ChatWidget from './components/ui/ChatWidget'

function App() {


  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />

        <Route path="/dashboard" element={<ProtectedRoute roles={["admin"]}><DashboardPage /></ProtectedRoute>} />
        <Route path="/taskform" element={<ProtectedRoute roles={["admin"]}><TaskFormPage /></ProtectedRoute>} />
        <Route path="/task-management" element={<ProtectedRoute roles={["admin"]}><TaskManagementPage /></ProtectedRoute>} />
        <Route path="/teams" element={<ProtectedRoute roles={["admin"]}><TeamsPage /></ProtectedRoute>} />
        <Route path="/meetings" element={<ProtectedRoute roles={["admin", "employee"]}><MeetingsPage /></ProtectedRoute>} />
        <Route path="/employee" element={<ProtectedRoute roles={["admin"]}><Employee /></ProtectedRoute>} />
        <Route path="/employee-dashboard" element={<ProtectedRoute roles={["employee"]}><EmployeeDashboard /></ProtectedRoute>} />
        <Route path="/employee-tasks" element={<ProtectedRoute roles={["employee"]}><EmployeeTasksPage /></ProtectedRoute>} />
        <Route path="/employee-teams" element={<ProtectedRoute roles={["employee"]}><EmployeeTeamsPage /></ProtectedRoute>} />
        <Route path="/employee-projects" element={<ProtectedRoute roles={["employee"]}><EmployeeProjectSuggestionsPage /></ProtectedRoute>} />
        <Route path="/register" element={<ProtectedRoute roles={["employee"]}><RegisterDemo /></ProtectedRoute>} />
        <Route path="/login" element={<ProtectedRoute roles={["employee"]}><CardDemo /></ProtectedRoute>} />



      </Routes>




    </>
  )
}

export default App
