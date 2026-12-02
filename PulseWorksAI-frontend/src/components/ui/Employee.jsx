import React, { useState, useEffect } from "react";
import api from "../../config/api";
import { useForm } from "react-hook-form";

function Employee() {
    const [employees, setEmployees] = useState([]);
    const [editId, setEditId] = useState(null);

    // React Hook Form
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm();

    // GET - Fetch all employees
    const fetchEmployees = async () => {
        try {
            const response = await api.get("/employees");
            setEmployees(response.data);
        } catch (error) {
            console.log(error);
            alert("Error fetching employees");
        }
    };

    useEffect(() => {
        fetchEmployees();
    }, []);

    // POST - Add employee
    const addEmployee = async (data) => {
        try {
            await api.post("/employees", data);

            alert("Employee added successfully");

            reset();
            fetchEmployees();
        } catch (error) {
            alert(error.response?.data?.message || "Error adding employee");
        }
    };

    // PUT - Update employee
    const updateEmployee = async (data) => {
        try {
            await api.put(`/employees/${editId}`, data);

            alert("Employee updated successfully");

            reset();
            setEditId(null);
            fetchEmployees();
        } catch (error) {
            alert(error.response?.data?.message || "Error updating employee");
        }
    };

    // Load employee details into form
    const editEmployee = (employee) => {
        reset({
            name: employee.name,
            email: employee.email,
        });

        setEditId(employee._id);
    };

    // DELETE - Delete employee
    const deleteEmployee = async (id) => {
        if (window.confirm("Are you sure you want to delete?")) {
            try {
                await api.delete(`/employees/${id}`);

                alert("Employee deleted successfully");

                fetchEmployees();
            } catch (error) {
                alert(error.response?.data?.message || "Error deleting employee");
            }
        }
    };

    // Reset form
    const resetForm = () => {
        reset({
            name: "",
            email: "",
        });

        setEditId(null);
    };

    return (
        <div className="container">
            <h1>Employee Management System</h1>

            {/* Employee Form */}
            <form onSubmit={handleSubmit(editId ? updateEmployee : addEmployee)}>
                <input
                    type="text"
                    placeholder="Enter Employee Name"
                    {...register("name", {
                        required: "Employee name is required",
                    })}
                />

                {errors.name && <p>{errors.name.message}</p>}

                <input
                    type="email"
                    placeholder="Enter Employee Email"
                    {...register("email", {
                        required: "Employee email is required",
                    })}
                />

                {errors.email && <p>{errors.email.message}</p>}

                <button type="submit">
                    {editId ? "Update Employee" : "Add Employee"}
                </button>

                {editId && (
                    <button type="button" onClick={resetForm}>
                        Cancel
                    </button>
                )}
            </form>

            {/* Employee List */}
            <h2>Employee List</h2>

            <table border="1" cellPadding="10">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Actions</th>
                    </tr>
                </thead>

                <tbody>
                    {employees.length === 0 ? (
                        <tr>
                            <td colSpan="3">No employees found</td>
                        </tr>
                    ) : (
                        employees.map((employee) => (
                            <tr key={employee._id}>
                                <td>{employee.name}</td>
                                <td>{employee.email}</td>
                                <td>
                                    <button onClick={() => editEmployee(employee)}>Edit</button>

                                    <button onClick={() => deleteEmployee(employee._id)}>
                                        Delete
                                    </button>
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
}

export default Employee;