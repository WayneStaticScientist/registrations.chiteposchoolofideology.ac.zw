"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";

import {
  createAcademicCourse,
  deleteAcademicCourse,
  getAcademicCourses,
  updateAcademicCourse,
  type CourseDocumentCategory,
  type CourseDocumentRequirement,
} from "@/services/api";

interface PrerequisiteRef {
  _id: string;
  code: string;
  title: string;
}

interface AttachedModule {
  _id: string;
  code: string;
  title: string;
  description: string;
  weight: number;
  attendanceWeight: number;
  requireAllQuizzes: boolean;
  lecturerName: string;
}

interface AcademicCourseItem {
  _id: string;
  code: string;
  title: string;
  description: string;
  isActive: boolean;
  prerequisites: PrerequisiteRef[];
  prerequisiteCourseIds: string[];
  requiredDocuments?: CourseDocumentRequirement[];
  modules: AttachedModule[];
  moduleCount: number;
}

const DOC_PRESETS: Array<{
  label: string;
  buttonText: string;
  category: CourseDocumentCategory;
  maxFiles: number;
}> = [
  {
    buttonText: "Government ID",
    label: "Government-Issued ID",
    category: "government_id",
    maxFiles: 1,
  },
  {
    buttonText: "ZANU PF Card",
    label: "ZANU PF Membership Card",
    category: "zanupf_card",
    maxFiles: 1,
  },
  {
    buttonText: "Certificate (1-2)",
    label: "Certificate",
    category: "certificate",
    maxFiles: 2,
  },
  {
    buttonText: "Academic Results (1-3)",
    label: "Grade 7 Results",
    category: "academic_results",
    maxFiles: 3,
  },
  {
    buttonText: "Custom Document",
    label: "Supporting Document",
    category: "other",
    maxFiles: 1,
  },
];

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<AcademicCourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<AcademicCourseItem | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [selectedPrereqIds, setSelectedPrereqIds] = useState<string[]>([]);
  const [requiredDocuments, setRequiredDocuments] = useState<
    CourseDocumentRequirement[]
  >([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const loadCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAcademicCourses();

      setCourses(res.courses ?? []);
    } catch {
      setCourses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setCode("");
    setTitle("");
    setDescription("");
    setIsActive(true);
    setSelectedPrereqIds([]);
    setRequiredDocuments([]);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (course: AcademicCourseItem) => {
    setEditingCourse(course);
    setCode(course.code);
    setTitle(course.title);
    setDescription(course.description ?? "");
    setIsActive(course.isActive !== false);
    setSelectedPrereqIds(
      course.prerequisiteCourseIds ?? course.prerequisites.map((p) => p._id),
    );
    setRequiredDocuments(
      (course.requiredDocuments ?? []).map((d) => ({
        key: d.key,
        label: d.label,
        category: d.category ?? "other",
        required: d.required !== false,
        maxFiles: d.maxFiles ?? 1,
      })),
    );
    setFormError("");
    setModalOpen(true);
  };

  const togglePrereq = (id: string) => {
    setSelectedPrereqIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const addDocumentRequirement = (preset: (typeof DOC_PRESETS)[number]) => {
    setRequiredDocuments((prev) => [
      ...prev,
      {
        label: preset.label,
        category: preset.category,
        required: true,
        maxFiles: preset.maxFiles,
      },
    ]);
  };

  const updateDocReq = (
    index: number,
    patch: Partial<CourseDocumentRequirement>,
  ) => {
    setRequiredDocuments((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const removeDocReq = (index: number) => {
    setRequiredDocuments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!code.trim() || !title.trim()) {
      setFormError("Course code and title are required.");

      return;
    }
    const invalidDoc = requiredDocuments.find((d) => !d.label.trim());

    if (invalidDoc) {
      setFormError("Every enrollment document requirement needs a label.");

      return;
    }

    setSaving(true);
    try {
      const sanitizedDocs = requiredDocuments.map((d) => ({
        key: d.key,
        label: d.label.trim(),
        category: d.category,
        required: d.required,
        maxFiles: Math.min(5, Math.max(1, Number(d.maxFiles) || 1)),
      }));

      if (editingCourse) {
        await updateAcademicCourse(editingCourse._id, {
          code: code.trim().toUpperCase(),
          title: title.trim(),
          description: description.trim(),
          prerequisiteCourseIds: selectedPrereqIds,
          requiredDocuments: sanitizedDocs,
          isActive,
        });
      } else {
        await createAcademicCourse({
          code: code.trim().toUpperCase(),
          title: title.trim(),
          description: description.trim(),
          prerequisiteCourseIds: selectedPrereqIds,
          requiredDocuments: sanitizedDocs,
          isActive,
        });
      }
      setModalOpen(false);
      await loadCourses();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      setFormError(axiosErr.response?.data?.error || "Failed to save course.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (course: AcademicCourseItem) => {
    if (
      !window.confirm(
        `Delete course "${course.title}" (${course.code})? This only works if no modules, enrollments, or dependent courses exist.`,
      )
    ) {
      return;
    }
    try {
      await deleteAcademicCourse(course._id);
      await loadCourses();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      alert(axiosErr.response?.data?.error || "Could not delete course.");
    }
  };

  const filtered = courses.filter((c) => {
    const q = search.trim().toLowerCase();

    if (!q) return true;

    return (
      c.title.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q)
    );
  });

  const availablePrereqs = courses.filter(
    (c) => !editingCourse || c._id !== editingCourse._id,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Curriculum &amp; Admissions
          </p>
          <h1 className="mt-2 flex items-center gap-2 text-3xl font-bold tracking-tight text-slate-800">
            <BookOpen className="text-primary" size={28} />
            Courses
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Create courses that students apply to, assign prerequisite course
            tags, configure required application documents, and inspect modules
            attached by lecturers.
          </p>
        </div>

        <button
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-primary/90"
          type="button"
          onClick={openCreateModal}
        >
          <Plus size={18} />
          Create course
        </button>
      </div>

      <div className="relative max-w-md">
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          size={18}
        />
        <input
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-primary/30"
          placeholder="Search courses by title or code…"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <BookOpen className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <h2 className="text-lg font-bold text-slate-700">
            {courses.length === 0
              ? "No courses created yet"
              : "No matching courses"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {courses.length === 0
              ? "Create your first course so applicants can apply and lecturers can attach ordered modules to it."
              : "Try another search keyword."}
          </p>
          {courses.length === 0 && (
            <button
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
              type="button"
              onClick={openCreateModal}
            >
              <Plus size={16} />
              Create course
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((course) => {
            const expanded = Boolean(expandedIds[course._id]);
            const docReqs = course.requiredDocuments ?? [];

            return (
              <div
                key={course._id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-col gap-4 p-6 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-primary">
                        {course.code}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          course.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {course.isActive
                          ? "Active for applications"
                          : "Inactive"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        <Layers size={12} />
                        {course.moduleCount}{" "}
                        {course.moduleCount === 1 ? "module" : "modules"}
                      </span>
                    </div>

                    <h2 className="text-xl font-bold text-slate-900">
                      {course.title}
                    </h2>
                    {course.description && (
                      <p className="text-sm text-slate-600">
                        {course.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-400">
                        <Tag size={12} />
                        Prerequisites:
                      </span>
                      {course.prerequisites.length === 0 ? (
                        <span className="text-xs font-medium text-slate-500">
                          None (open entry)
                        </span>
                      ) : (
                        course.prerequisites.map((p) => (
                          <span
                            key={p._id}
                            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800"
                          >
                            {p.code} — {p.title}
                          </span>
                        ))
                      )}
                    </div>

                    {docReqs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-400">
                          <FileCheck2 size={12} />
                          Uploads:
                        </span>
                        {docReqs.map((doc, i) => (
                          <span
                            key={`${doc.key || doc.label}-${i}`}
                            className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-900"
                          >
                            {doc.label}
                            <span className="text-[10px] text-sky-600">
                              ({doc.required ? "Required" : "Optional"} · max{" "}
                              {doc.maxFiles})
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [course._id]: !prev[course._id],
                        }))
                      }
                    >
                      {expanded ? (
                        <>
                          <ChevronUp size={14} />
                          Hide modules
                        </>
                      ) : (
                        <>
                          <ChevronDown size={14} />
                          View modules ({course.moduleCount})
                        </>
                      )}
                    </button>
                    <button
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
                      type="button"
                      onClick={() => openEditModal(course)}
                    >
                      <Pencil size={14} />
                      Edit
                    </button>
                    <button
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete course"
                      type="button"
                      onClick={() => void handleDelete(course)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-4">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Attached Modules (Ordered by Weight)
                    </p>
                    {course.modules.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No modules attached yet. Lecturers can attach modules to
                        this course from the Lecturer Portal.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {course.modules.map((m) => (
                          <div
                            key={m._id}
                            className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded bg-primary/10 px-2 py-0.5 font-bold uppercase text-primary">
                                {m.code}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                                Weight #{m.weight}
                              </span>
                            </div>
                            <p className="mt-2 text-sm font-bold text-slate-900">
                              {m.title}
                            </p>
                            <p className="mt-1 text-slate-500">
                              Lecturer: {m.lecturerName}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                {m.requireAllQuizzes
                                  ? "All quizzes required"
                                  : "Quizzes optional"}
                              </span>
                              <span className="rounded bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                                {m.attendanceWeight}% resource progress
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Course Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            role="presentation"
            onClick={() => !saving && setModalOpen(false)}
          />
          <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editingCourse ? "Edit Course" : "Create Course"}
                </h2>
                <p className="text-xs text-slate-500">
                  Configure course details, prerequisite tags, and required
                  enrollment documents.
                </p>
              </div>
              <button
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                disabled={saving}
                type="button"
                onClick={() => setModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {formError}
              </div>
            )}

            <form className="space-y-5 text-sm" onSubmit={handleSave}>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block font-bold text-slate-700">
                    Course code *
                  </span>
                  <input
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 uppercase outline-none focus:border-primary focus:bg-white"
                    placeholder="e.g. BOC101"
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block font-bold text-slate-700">
                    Course title *
                  </span>
                  <input
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white"
                    placeholder="e.g. Basic Orientation Course"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block font-bold text-slate-700">
                  Description
                </span>
                <textarea
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-primary focus:bg-white"
                  placeholder="Overview of what this course covers..."
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-slate-700">
                    <Tag className="text-amber-600" size={14} />
                    Prerequisite Course Tags
                  </span>
                  {selectedPrereqIds.length > 0 && (
                    <button
                      className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                      type="button"
                      onClick={() => setSelectedPrereqIds([])}
                    >
                      Clear tags
                    </button>
                  )}
                </div>
                <p className="mb-2 text-xs text-slate-500">
                  Applicants must have completed all selected prerequisite
                  courses before their application will be accepted.
                </p>

                {availablePrereqs.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-400">
                    No other courses exist yet to set as prerequisites.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    {availablePrereqs.map((c) => {
                      const selected = selectedPrereqIds.includes(c._id);

                      return (
                        <button
                          key={c._id}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-all ${
                            selected
                              ? "border-amber-400 bg-amber-100 text-amber-900 shadow-2xs"
                              : "border-slate-200 bg-white text-slate-600 hover:border-primary/40"
                          }`}
                          type="button"
                          onClick={() => togglePrereq(c._id)}
                        >
                          <span>
                            {c.code} — {c.title}
                          </span>
                          {selected && <X size={12} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Enrollment Document Requirements */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div>
                  <span className="flex items-center gap-1.5 font-bold text-slate-800">
                    <FileCheck2 className="text-primary" size={15} />
                    Enrollment Document Uploads
                  </span>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Add document slots applicants must upload when applying for
                    this course (e.g. Government ID, ZANU PF Card, Certificate
                    1–2, Academic Results 1–3 with custom labels like
                    &ldquo;Grade 7 Results&rdquo;).
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {DOC_PRESETS.map((preset) => (
                    <button
                      key={preset.buttonText}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-white px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/5"
                      type="button"
                      onClick={() => addDocumentRequirement(preset)}
                    >
                      <Plus size={12} />
                      {preset.buttonText}
                    </button>
                  ))}
                </div>

                {requiredDocuments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-white p-3 text-center text-xs text-slate-400">
                    No document uploads required yet. Click a button above to
                    add upload fields.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {requiredDocuments.map((doc, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1">
                          <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                            Label shown to applicant
                          </label>
                          <input
                            required
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-primary focus:bg-white"
                            placeholder="e.g. Grade 7 Results"
                            type="text"
                            value={doc.label}
                            onChange={(e) =>
                              updateDocReq(idx, { label: e.target.value })
                            }
                          />
                        </div>

                        <div className="w-28">
                          <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                            Max files
                          </label>
                          <select
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-primary"
                            value={doc.maxFiles}
                            onChange={(e) =>
                              updateDocReq(idx, {
                                maxFiles: Number(e.target.value),
                              })
                            }
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>
                                {n} {n === 1 ? "file" : "files"}
                              </option>
                            ))}
                          </select>
                        </div>

                        <label className="flex items-center gap-1.5 pt-3 text-xs font-semibold text-slate-700 sm:pt-4">
                          <input
                            checked={doc.required}
                            className="h-3.5 w-3.5 accent-primary"
                            type="checkbox"
                            onChange={(e) =>
                              updateDocReq(idx, { required: e.target.checked })
                            }
                          />
                          Required
                        </label>

                        <button
                          className="self-end rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:mt-4"
                          title="Remove document requirement"
                          type="button"
                          onClick={() => removeDocReq(idx)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-semibold text-slate-700">
                <input
                  checked={isActive}
                  className="h-4 w-4 accent-primary"
                  type="checkbox"
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                Accepting applications (visible on public enrollment form)
              </label>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
                  disabled={saving}
                  type="button"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50"
                  disabled={saving}
                  type="submit"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingCourse ? "Save Changes" : "Create Course"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
