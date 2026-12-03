"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Briefcase, Plus, Search } from "lucide-react";
import { Spinner } from "@heroui/spinner";

import api from "@/services/api";

type StaffPermission = "admin" | "lecturer";

type Employee = {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: StaffPermission;
  roles?: StaffPermission[];
  createdAt: string;
};

type FormState = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  permissions: Record<StaffPermission, boolean>;
};

const emptyForm: FormState = {
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  permissions: { admin: false, lecturer: true },
};

function staffRolesFromEmployee(emp: Employee): StaffPermission[] {
  const fromArray =
    emp.roles?.filter((r) => r === "admin" || r === "lecturer") ?? [];

  if (fromArray.length > 0) return fromArray;

  return emp.role === "admin" ? ["admin"] : ["lecturer"];
}

function permissionsToRoles(
  permissions: Record<StaffPermission, boolean>,
): StaffPermission[] {
  const roles: StaffPermission[] = [];

  if (permissions.admin) roles.push("admin");
  if (permissions.lecturer) roles.push("lecturer");

  return roles;
}

function formatRolesLabel(roles: StaffPermission[]): string {
  if (roles.length === 0) return "—";

  return roles.map((r) => (r === "admin" ? "Admin" : "Lecturer")).join(" + ");
}

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isEditing = editingId !== null;

  const fetchEmployees = async () => {
    try {
      const res = await api.get("/users/admin/employees");

      if (res.data?.data) {
        setEmployees(res.data.data);
      }
    } catch (err) {
      console.error("Failed to fetch employees", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    if (!q) return employees;

    return employees.filter(
      (emp) =>
        emp.firstName?.toLowerCase().includes(q) ||
        emp.lastName?.toLowerCase().includes(q) ||
        emp.email?.toLowerCase().includes(q) ||
        staffRolesFromEmployee(emp).some((r) => r.includes(q)),
    );
  }, [employees, searchQuery]);

  const resetFormState = () => {
    setFormData(emptyForm);
    setEditingId(null);
    setError("");
    setSuccess("");
  };

  const openCreateForm = () => {
    resetFormState();
    setShowForm(true);
  };

  const openEditForm = (emp: Employee) => {
    const roles = staffRolesFromEmployee(emp);

    setEditingId(emp._id);
    setFormData({
      firstName: emp.firstName ?? "",
      lastName: emp.lastName ?? "",
      email: emp.email ?? "",
      password: "",
      permissions: {
        admin: roles.includes("admin"),
        lecturer: roles.includes("lecturer"),
      },
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const handleCancelForm = () => {
    setShowForm(false);
    resetFormState();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const togglePermission = (key: StaffPermission) => {
    setFormData((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [key]: !prev.permissions[key],
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");
    setSuccess("");

    const roles = permissionsToRoles(formData.permissions);

    if (roles.length === 0) {
      setError("Select at least one permission: Admin and/or Lecturer.");
      setIsSubmitting(false);

      return;
    }

    try {
      const basePayload = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        roles,
      };

      if (isEditing && editingId) {
        const payload: Record<string, unknown> = { ...basePayload };

        if (formData.password.trim()) {
          payload.password = formData.password;
        }
        await api.patch(`/users/admin/employees/${editingId}`, payload);
        setSuccess("Employee updated successfully!");
      } else {
        await api.post("/users/admin/employees", {
          ...basePayload,
          password: formData.password,
        });
        setSuccess("Employee created successfully!");
      }

      resetFormState();
      await fetchEmployees();
      setTimeout(() => setShowForm(false), 1500);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      setError(axiosErr.response?.data?.error || "Network error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner color="success" size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-zinc-900 mb-2">
            Staff & Roles
          </h1>
          <p className="text-zinc-500">
            Manage your administrators and lecturers.
          </p>
        </div>
        <button
          className="flex items-center gap-2 bg-zinc-900 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-zinc-800 transition-colors shadow-lg"
          type="button"
          onClick={() =>
            showForm && !isEditing ? handleCancelForm() : openCreateForm()
          }
        >
          <Plus size={20} /> {showForm && !isEditing ? "Cancel" : "Add Staff"}
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-3xl p-8 border border-zinc-100 shadow-sm animate-in fade-in slide-in-from-top-4 duration-500 mb-8">
          <div className="flex items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center">
                <Briefcase size={20} />
              </div>
              <h3 className="text-xl font-bold">
                {isEditing ? "Edit Employee" : "Register New Employee"}
              </h3>
            </div>
            {isEditing && (
              <button
                className="text-sm font-semibold text-zinc-500 hover:text-zinc-800"
                type="button"
                onClick={handleCancelForm}
              >
                Cancel edit
              </button>
            )}
          </div>

          {error && (
            <div className="bg-red-50 text-red-600 p-4 rounded-xl mb-6 font-medium text-sm">
              {error}
            </div>
          )}

          {success && (
            <div className="bg-emerald-50 text-emerald-600 p-4 rounded-xl mb-6 font-medium text-sm">
              {success}
            </div>
          )}

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-bold text-zinc-700">
                  First Name
                </label>
                <input
                  required
                  className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  name="firstName"
                  type="text"
                  value={formData.firstName}
                  onChange={handleInputChange}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-zinc-700">
                  Last Name
                </label>
                <input
                  required
                  className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  name="lastName"
                  type="text"
                  value={formData.lastName}
                  onChange={handleInputChange}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-zinc-700">
                  Email Address
                </label>
                <input
                  required
                  className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleInputChange}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-zinc-700">
                  Password{isEditing ? " (leave blank to keep current)" : ""}
                </label>
                <input
                  className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  minLength={6}
                  name="password"
                  required={!isEditing}
                  type="password"
                  value={formData.password}
                  onChange={handleInputChange}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="text-sm font-bold text-zinc-700">
                  Permissions
                </label>
                <p className="text-xs text-zinc-500 mb-2">
                  Staff can be admin only, lecturer only, or both (common for
                  institution leads).
                </p>
                <div className="flex gap-4">
                  <button
                    className={`flex-1 flex items-center gap-3 p-4 rounded-xl border-2 text-left transition-all ${formData.permissions.admin ? "border-emerald-500 bg-emerald-50/50" : "border-zinc-200 bg-zinc-50 hover:border-zinc-300"}`}
                    type="button"
                    onClick={() => togglePermission("admin")}
                  >
                    <input
                      readOnly
                      checked={formData.permissions.admin}
                      className="w-5 h-5 accent-emerald-600 pointer-events-none"
                      type="checkbox"
                    />
                    <div>
                      <p className="font-bold text-zinc-900">Administrator</p>
                      <p className="text-xs text-zinc-500">
                        Registrations portal & fees
                      </p>
                    </div>
                  </button>
                  <button
                    className={`flex-1 flex items-center gap-3 p-4 rounded-xl border-2 text-left transition-all ${formData.permissions.lecturer ? "border-emerald-500 bg-emerald-50/50" : "border-zinc-200 bg-zinc-50 hover:border-zinc-300"}`}
                    type="button"
                    onClick={() => togglePermission("lecturer")}
                  >
                    <input
                      readOnly
                      checked={formData.permissions.lecturer}
                      className="w-5 h-5 accent-emerald-600 pointer-events-none"
                      type="checkbox"
                    />
                    <div>
                      <p className="font-bold text-zinc-900">Lecturer</p>
                      <p className="text-xs text-zinc-500">
                        Courses, live sessions, content
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <button
                className={`px-8 py-3 bg-emerald-600 text-white rounded-xl font-bold flex items-center gap-2 hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 ${isSubmitting ? "opacity-70 cursor-not-allowed" : ""}`}
                disabled={isSubmitting}
                type="submit"
              >
                {isSubmitting
                  ? "Processing..."
                  : isEditing
                    ? "Save Changes"
                    : "Create Account"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-zinc-100 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-zinc-100 flex justify-between items-center bg-zinc-50/50">
          <h3 className="font-bold text-lg text-zinc-800">Current Directory</h3>
          <div className="relative">
            <Search
              className="absolute left-3 top-2.5 text-zinc-400"
              size={16}
            />
            <input
              className="pl-10 pr-4 py-2 bg-white border border-zinc-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none w-64"
              placeholder="Search staff..."
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-zinc-50 text-zinc-500 text-xs uppercase font-bold tracking-wider">
              <tr>
                <th className="px-6 py-4">Name</th>
                <th className="px-6 py-4">Contact</th>
                <th className="px-6 py-4">Permissions</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td
                    className="px-6 py-12 text-center text-zinc-500"
                    colSpan={4}
                  >
                    {employees.length === 0
                      ? "No employees found. Add your first staff member above."
                      : "No staff match your search."}
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => (
                  <tr
                    key={emp._id}
                    className="hover:bg-zinc-50/80 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center uppercase">
                          {emp.firstName?.[0] || ""}
                          {emp.lastName?.[0] || ""}
                        </div>
                        <div>
                          <div className="font-bold text-zinc-900">
                            {emp.firstName} {emp.lastName}
                          </div>
                          <div className="text-xs text-zinc-500">
                            Joined{" "}
                            {new Date(emp.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-zinc-700">
                        {emp.email}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {staffRolesFromEmployee(emp).map((r) => (
                          <span
                            key={r}
                            className={`px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase ${
                              r === "admin"
                                ? "bg-purple-100 text-purple-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">
                        {formatRolesLabel(staffRolesFromEmployee(emp))}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        className="text-emerald-600 hover:text-emerald-800 font-semibold text-sm"
                        type="button"
                        onClick={() => openEditForm(emp)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
