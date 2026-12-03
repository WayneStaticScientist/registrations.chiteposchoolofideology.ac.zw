"use client";

import { Loader2, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";

import api, { getAcademicCourses } from "@/services/api";

type InitialStatus = "accepted" | "pending" | "registered";

type CourseOption = {
  _id: string;
  code: string;
  title: string;
  prerequisites?: Array<{ _id: string; code: string; title: string }>;
};

const emptyForm = {
  firstName: "",
  lastName: "",
  nationalId: "",
  phoneNumber: "",
  email: "",
  countryOfResidence: "Zimbabwe",
  city: "",
  birthCity: "",
  courseId: "",
  bypassPrerequisites: false,
  initialStatus: "accepted" as InitialStatus,
  password: "",
};

export function AddStudentModal({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: (createdId: string, studentName: string) => void;
}) {
  const [form, setForm] = useState(emptyForm);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(emptyForm);
      setError("");
      setBusy(false);
      void getAcademicCourses()
        .then((res) => {
          const list: CourseOption[] = res.courses ?? [];

          setCourses(list);
          if (list.length > 0) {
            setForm((prev) => ({
              ...prev,
              courseId: prev.courseId || list[0]._id,
            }));
          }
        })
        .catch(() => setCourses([]));
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;

    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (
      form.initialStatus === "registered" &&
      form.password.trim().length > 0 &&
      form.password.trim().length < 6
    ) {
      setError(
        "Initial student portal password must be at least 6 characters.",
      );

      return;
    }

    setBusy(true);
    try {
      const res = await api.post<{
        data: { _id: string; firstName: string; lastName: string };
      }>("/enrollments/admin/manual", {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        nationalId: form.nationalId.trim(),
        phoneNumber: form.phoneNumber.trim(),
        email: form.email.trim(),
        countryOfResidence: form.countryOfResidence.trim(),
        city: form.city.trim(),
        birthCity: form.birthCity.trim(),
        courseId: form.courseId || undefined,
        bypassPrerequisites: form.bypassPrerequisites,
        initialStatus: form.initialStatus,
        password:
          form.initialStatus === "registered" && form.password.trim()
            ? form.password.trim()
            : undefined,
      });

      const created = res.data.data;
      const name = `${created.firstName} ${created.lastName}`.trim();

      onAdded(created._id, name);
      onClose();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      setError(axiosErr.response?.data?.error || "Could not add student.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="presentation"
    >
      <button
        aria-label="Close add student dialog"
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        type="button"
        onClick={() => {
          if (!busy) onClose();
        }}
      />
      <div
        aria-labelledby="add-student-title"
        aria-modal="true"
        className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <UserPlus size={20} />
            </div>
            <div>
              <h2
                className="text-lg font-bold text-slate-900"
                id="add-student-title"
              >
                Add student manually
              </h2>
              <p className="text-xs text-slate-500">
                Register a walk-in or direct-entry student into the system.
              </p>
            </div>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            disabled={busy}
            type="button"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <form
          className="flex-1 space-y-4 overflow-y-auto p-6 text-sm"
          onSubmit={(e) => void handleSubmit(e)}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                First name *
              </span>
              <input
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                name="firstName"
                placeholder="e.g. Tatenda"
                value={form.firstName}
                onChange={handleChange}
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                Last name *
              </span>
              <input
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                name="lastName"
                placeholder="e.g. Moyo"
                value={form.lastName}
                onChange={handleChange}
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                National ID *
              </span>
              <input
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono uppercase outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                name="nationalId"
                placeholder="e.g. 631234567A42"
                value={form.nationalId}
                onChange={handleChange}
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                Phone number *
              </span>
              <input
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                name="phoneNumber"
                placeholder="+263771234567"
                type="tel"
                value={form.phoneNumber}
                onChange={handleChange}
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                Email address *
              </span>
              <input
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                name="email"
                placeholder="student@example.com"
                type="email"
                value={form.email}
                onChange={handleChange}
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                Country of residence *
              </span>
              <input
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                name="countryOfResidence"
                placeholder="Zimbabwe"
                value={form.countryOfResidence}
                onChange={handleChange}
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                City / Town of residence *
              </span>
              <input
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                name="city"
                placeholder="Harare"
                value={form.city}
                onChange={handleChange}
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                Birth city *
              </span>
              <input
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                name="birthCity"
                placeholder="Bulawayo"
                value={form.birthCity}
                onChange={handleChange}
              />
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            {courses.length > 0 && (
              <div className="space-y-2">
                <label className="block">
                  <span className="mb-1 block font-bold text-slate-700">
                    Course applying for
                  </span>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-medium outline-none focus:border-primary"
                    name="courseId"
                    value={form.courseId}
                    onChange={handleChange}
                  >
                    {courses.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                </label>
                {(() => {
                  const sel = courses.find((c) => c._id === form.courseId);

                  if (!sel?.prerequisites?.length) return null;

                  return (
                    <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <p className="font-semibold">
                        Prerequisite(s):{" "}
                        {sel.prerequisites
                          .map((p) => `${p.code} — ${p.title}`)
                          .join(", ")}
                      </p>
                      <label className="flex items-center gap-2 font-medium">
                        <input
                          checked={form.bypassPrerequisites}
                          className="h-3.5 w-3.5 accent-primary"
                          type="checkbox"
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              bypassPrerequisites: e.target.checked,
                            }))
                          }
                        />
                        Admin override prerequisites for this student
                      </label>
                    </div>
                  );
                })()}
              </div>
            )}

            <label className="block">
              <span className="mb-1 block font-bold text-slate-700">
                Initial enrollment status
              </span>
              <select
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-medium outline-none focus:border-primary"
                name="initialStatus"
                value={form.initialStatus}
                onChange={handleChange}
              >
                <option value="accepted">
                  Accepted — billed mandatory fees (can pay &amp; activate
                  portal)
                </option>
                <option value="pending">Pending — awaiting review</option>
                <option value="registered">
                  Registered — billed &amp; marked registered immediately
                </option>
              </select>
            </label>

            {form.initialStatus === "registered" && (
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-700">
                  Initial student portal password (optional, min 6 chars)
                </span>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-primary"
                  minLength={6}
                  name="password"
                  placeholder="Provide a password to create their portal login immediately"
                  type="password"
                  value={form.password}
                  onChange={handleChange}
                />
              </label>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              className="rounded-xl border border-slate-200 px-5 py-2.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              disabled={busy}
              type="button"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 font-bold text-white shadow-sm hover:bg-primary/90 disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save student
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
