"use client";

import {
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { CertificateTemplate } from "@/components/CertificateTemplate";
import {
  IssueCertificateDialog,
  type BulkIssueResponse,
  type CertificateRecipient,
} from "@/components/certifications/IssueCertificateDialog";
import { IssuedCertificateActions } from "@/components/certifications/IssuedCertificateActions";
import { downloadBulkCertificatesPdf } from "@/lib/certificate-export";
import { exportToCsv } from "@/lib/csv-export";
import api, { getAcademicCourses } from "@/services/api";

type EnrollmentRef = {
  _id?: string;
  firstName?: string;
  lastName?: string;
  nationalId?: string;
  status?: string;
  email?: string;
};

type CertificateRow = {
  _id: string;
  certificateId: string;
  issueDate?: string;
  performanceSummary?: string;
  courseName?: string;
  certificateType?: string;
  heldAt?: string;
  enrollmentId?: EnrollmentRef | null;
};

type CandidateRow = {
  _id: string;
  firstName: string;
  lastName: string;
  nationalId: string;
  email?: string;
  phoneNumber: string;
  status: string;
  courseId?: string;
  courseCode?: string;
  courseTitle?: string;
  totalBilled: number;
  totalPaid: number;
  amountDue: number;
  feesSettled: boolean;
  hasStudentAccount: boolean;
  isCertified: boolean;
  certificateId?: string;
  completedQuizzes: number;
  averageScore: number;
  attendanceRate: number;
};

type IssueMode = "search" | "condition";

function toRecipient(c: CandidateRow): CertificateRecipient {
  return {
    enrollmentId: c._id,
    studentName: `${c.firstName} ${c.lastName}`.trim(),
    nationalId: c.nationalId,
    status: c.status,
    courseId: c.courseId,
    courseCode: c.courseCode,
    courseTitle: c.courseTitle,
    amountDue: c.amountDue,
    averageScore: c.averageScore,
    completedQuizzes: c.completedQuizzes,
    attendanceRate: c.attendanceRate,
    hasStudentAccount: c.hasStudentAccount,
  };
}

export default function CertificationsPage() {
  // Issued register state
  const [rows, setRows] = useState<CertificateRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [issuedSearchInput, setIssuedSearchInput] = useState("");
  const [issuedSearch, setIssuedSearch] = useState("");
  const [selectedCertIds, setSelectedCertIds] = useState<string[]>([]);
  const [bulkDownloading, setBulkDownloading] = useState(false);

  // Bulk issuance workspace state
  const [mode, setMode] = useState<IssueMode>("search");
  const [courseFilter, setCourseFilter] = useState("");
  const [availableCourses, setAvailableCourses] = useState<
    Array<{ _id: string; code: string; title: string }>
  >([]);
  const [candidateSearch, setCandidateSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<
    "registered" | "accepted_or_registered"
  >("registered");
  const [feesSettledOnly, setFeesSettledOnly] = useState(true);
  const [excludeCertified, setExcludeCertified] = useState(true);
  const [minScore, setMinScore] = useState("");
  const [minQuizzes, setMinQuizzes] = useState("");
  const [minAttendance, setMinAttendance] = useState("");
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [candidatesTotal, setCandidatesTotal] = useState(0);
  const [completedLiveSessions, setCompletedLiveSessions] = useState(0);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [candidatesLoadedOnce, setCandidatesLoadedOnce] = useState(false);

  // Queued certification list & big dialog
  const [queue, setQueue] = useState<CertificateRecipient[]>([]);
  const [issueDialogOpen, setIssueDialogOpen] = useState(false);
  const [issueResult, setIssueResult] = useState<BulkIssueResponse | null>(
    null,
  );

  const loadIssued = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: CertificateRow[]; total: number }>(
        "/users/admin/certificates",
        { params: { q: issuedSearch.trim() || undefined, limit: 300 } },
      );

      setRows(res.data.data ?? []);
      setTotal(res.data.total ?? 0);
      setError("");
    } catch {
      setError("Could not load certificates.");
    } finally {
      setLoading(false);
    }
  }, [issuedSearch]);

  useEffect(() => {
    void loadIssued();
  }, [loadIssued]);

  useEffect(() => {
    void getAcademicCourses()
      .then((res) => setAvailableCourses(res.courses ?? []))
      .catch(() => setAvailableCourses([]));
  }, []);

  const fetchCandidates = useCallback(
    async (overrideMode?: IssueMode) => {
      const activeMode = overrideMode ?? mode;

      setLoadingCandidates(true);
      try {
        const params =
          activeMode === "search"
            ? {
                q: candidateSearch.trim() || undefined,
                courseId: courseFilter || undefined,
                stage: "accepted_or_registered",
                excludeCertified: excludeCertified ? "true" : "false",
                limit: 100,
              }
            : {
                courseId: courseFilter || undefined,
                stage: stageFilter,
                feesSettled: feesSettledOnly ? "true" : "false",
                minScore: minScore.trim() || undefined,
                minQuizzes: minQuizzes.trim() || undefined,
                minAttendance: minAttendance.trim() || undefined,
                excludeCertified: excludeCertified ? "true" : "false",
                limit: 200,
              };

        const res = await api.get<{
          data: CandidateRow[];
          total: number;
          completedLiveSessions: number;
        }>("/certificates/admin/candidates", { params });

        setCandidates(res.data.data ?? []);
        setCandidatesTotal(res.data.total ?? 0);
        setCompletedLiveSessions(res.data.completedLiveSessions ?? 0);
        setCandidatesLoadedOnce(true);
      } catch {
        alert("Could not load student candidates.");
      } finally {
        setLoadingCandidates(false);
      }
    },
    [
      mode,
      courseFilter,
      candidateSearch,
      excludeCertified,
      stageFilter,
      feesSettledOnly,
      minScore,
      minQuizzes,
      minAttendance,
    ],
  );

  // Load initial uncertified candidates on mount so search tab is immediately populated
  useEffect(() => {
    void fetchCandidates("search");
  }, []);

  const queueIds = useMemo(
    () => new Set(queue.map((item) => item.enrollmentId)),
    [queue],
  );

  const addToQueue = (candidate: CandidateRow) => {
    if (candidate.isCertified || queueIds.has(candidate._id)) return;
    setQueue((prev) => [...prev, toRecipient(candidate)]);
  };

  const addAllEligibleToQueue = () => {
    const eligible = candidates.filter(
      (c) => !c.isCertified && c.hasStudentAccount && !queueIds.has(c._id),
    );

    if (eligible.length === 0) return;
    setQueue((prev) => [...prev, ...eligible.map(toRecipient)]);
  };

  const removeFromQueue = (enrollmentId: string) => {
    setQueue((prev) =>
      prev.filter((item) => item.enrollmentId !== enrollmentId),
    );
  };

  const toggleCertSelection = (id: string) => {
    setSelectedCertIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleAllCerts = () => {
    if (selectedCertIds.length === rows.length) {
      setSelectedCertIds([]);
    } else {
      setSelectedCertIds(rows.map((r) => r._id));
    }
  };

  const selectedCertRows = useMemo(
    () => rows.filter((r) => selectedCertIds.includes(r._id)),
    [rows, selectedCertIds],
  );

  const handleBulkPdfDownload = async () => {
    if (selectedCertRows.length === 0) return;
    setBulkDownloading(true);
    try {
      await downloadBulkCertificatesPdf({
        templateIds: selectedCertRows.map((r) => `bulk-cert-export-${r._id}`),
        fileName: `Certificates_Batch_${new Date().toISOString().slice(0, 10)}.pdf`,
      });
    } catch {
      alert("Could not generate combined A4 certificates PDF.");
    } finally {
      setBulkDownloading(false);
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      `Issued_certificates_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Certificate ID",
        "Student Name",
        "National ID",
        "Issue Date",
        "Course",
        "Type",
        "Held At",
        "Performance Summary",
      ],
      rows.map((row) => {
        const en = row.enrollmentId;
        const name =
          en?.firstName || en?.lastName
            ? `${en?.firstName ?? ""} ${en?.lastName ?? ""}`.trim()
            : "Student";

        return [
          row.certificateId,
          name,
          en?.nationalId ?? "",
          row.issueDate ? new Date(row.issueDate).toISOString() : "",
          row.courseName ?? "",
          row.certificateType ?? "ATTENDANCE",
          row.heldAt ?? "Harare Campus",
          row.performanceSummary ?? "",
        ];
      }),
    );
  };

  const eligibleVisibleCount = candidates.filter(
    (c) => !c.isCertified && c.hasStudentAccount && !queueIds.has(c._id),
  ).length;

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          Credentials
        </p>
        <h1 className="mt-2 flex items-center gap-2 text-3xl font-bold tracking-tight text-slate-800">
          <Award className="text-primary" size={28} />
          Certifications
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Search students to add to an issuance list, filter by completion
          rules, review in a full A4 confirmation dialog, and download or
          batch-print A4 certificates.
        </p>
      </div>

      {issueResult && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-950">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 shrink-0 text-emerald-600"
                size={20}
              />
              <div>
                <p className="font-bold">
                  Certification batch complete:{" "}
                  {issueResult.summary.issuedCount} issued
                  {issueResult.summary.skippedCount > 0
                    ? `, ${issueResult.summary.skippedCount} skipped`
                    : ""}
                  {issueResult.summary.failedCount > 0
                    ? `, ${issueResult.summary.failedCount} failed`
                    : ""}
                </p>
                {issueResult.issued.length > 0 && (
                  <p className="mt-1 text-xs text-emerald-800">
                    Issued IDs:{" "}
                    <span className="font-mono">
                      {issueResult.issued
                        .map((i) => i.certificateId)
                        .join(", ")}
                    </span>
                  </p>
                )}
                {issueResult.failed.length > 0 && (
                  <ul className="mt-2 list-disc pl-4 text-xs text-rose-700">
                    {issueResult.failed.map((f) => (
                      <li key={f.enrollmentId}>
                        {f.studentName || f.enrollmentId}: {f.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <button
              aria-label="Dismiss"
              className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
              type="button"
              onClick={() => setIssueResult(null)}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Bulk / Search / Condition Certificate Issuer */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Offer &amp; bulk-issue certificates
            </h2>
            <p className="text-xs text-slate-500">
              Build a certification list by searching students or applying
              eligibility conditions.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                mode === "search"
                  ? "bg-white text-primary shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              type="button"
              onClick={() => setMode("search")}
            >
              <Search size={14} />
              Search &amp; Add to List
            </button>
            <button
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                mode === "condition"
                  ? "bg-white text-primary shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              type="button"
              onClick={() => setMode("condition")}
            >
              <Filter size={14} />
              Use a Condition
            </button>
          </div>
        </div>

        {mode === "search" ? (
          <form
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void fetchCandidates("search");
            }}
          >
            <div className="relative min-w-[240px] flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />
              <input
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
                placeholder="Search student by name, National ID, email, or phone…"
                type="search"
                value={candidateSearch}
                onChange={(e) => setCandidateSearch(e.target.value)}
              />
            </div>
            {availableCourses.length > 0 && (
              <select
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30"
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
              >
                <option value="">All courses</option>
                {availableCourses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            )}
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                checked={excludeCertified}
                className="h-4 w-4 accent-primary"
                type="checkbox"
                onChange={(e) => setExcludeCertified(e.target.checked)}
              />
              Hide already certified
            </label>
            <button
              className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
              disabled={loadingCandidates}
              type="submit"
            >
              {loadingCandidates ? "Searching…" : "Search students"}
            </button>
          </form>
        ) : (
          <form
            className="space-y-4 rounded-2xl border border-primary/20 bg-primary/5 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void fetchCandidates("condition");
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs">
                <span className="mb-1 block font-bold text-slate-700">
                  Enrollment stage
                </span>
                <select
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  value={stageFilter}
                  onChange={(e) =>
                    setStageFilter(
                      e.target.value as "registered" | "accepted_or_registered",
                    )
                  }
                >
                  <option value="registered">Registered students only</option>
                  <option value="accepted_or_registered">
                    Accepted &amp; Registered
                  </option>
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1 block font-bold text-slate-700">
                  Min average quiz score (%)
                </span>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  max={100}
                  min={0}
                  placeholder="e.g. 50"
                  type="number"
                  value={minScore}
                  onChange={(e) => setMinScore(e.target.value)}
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1 block font-bold text-slate-700">
                  Min completed quizzes
                </span>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  min={0}
                  placeholder="e.g. 1"
                  type="number"
                  value={minQuizzes}
                  onChange={(e) => setMinQuizzes(e.target.value)}
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1 block font-bold text-slate-700">
                  Min live attendance (%)
                </span>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  max={100}
                  min={0}
                  placeholder={
                    completedLiveSessions > 0
                      ? `e.g. 50 (${completedLiveSessions} sessions)`
                      : "e.g. 50"
                  }
                  type="number"
                  value={minAttendance}
                  onChange={(e) => setMinAttendance(e.target.value)}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    checked={feesSettledOnly}
                    className="h-4 w-4 accent-primary"
                    type="checkbox"
                    onChange={(e) => setFeesSettledOnly(e.target.checked)}
                  />
                  Fees settled only ($0 due)
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    checked={excludeCertified}
                    className="h-4 w-4 accent-primary"
                    type="checkbox"
                    onChange={(e) => setExcludeCertified(e.target.checked)}
                  />
                  Exclude already certified
                </label>
              </div>

              <button
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50"
                disabled={loadingCandidates}
                type="submit"
              >
                {loadingCandidates ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Filter size={16} />
                )}
                Find matching students
              </button>
            </div>
          </form>
        )}

        {/* Selected Queue Bar */}
        <div className="flex flex-col gap-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
              <Users className="text-emerald-700" size={18} />
              <span>
                Certification list:{" "}
                <span className="text-primary">{queue.length}</span> student
                {queue.length === 1 ? "" : "s"} selected
              </span>
            </div>
            {queue.length === 0 ? (
              <p className="mt-1 text-xs text-emerald-800/80">
                Use &ldquo;+ Add to list&rdquo; on students below, or click
                &ldquo;Add all eligible&rdquo; after running a condition or
                search.
              </p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {queue.map((item) => (
                  <span
                    key={item.enrollmentId}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                  >
                    {item.studentName}
                    <span className="font-mono text-[10px] text-slate-400">
                      {item.nationalId}
                    </span>
                    <button
                      aria-label={`Remove ${item.studentName}`}
                      className="rounded-full p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      type="button"
                      onClick={() => removeFromQueue(item.enrollmentId)}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {queue.length > 0 && (
              <button
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                type="button"
                onClick={() => setQueue([])}
              >
                <Trash2 size={14} />
                Clear list
              </button>
            )}
            <button
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={queue.length === 0}
              type="button"
              onClick={() => setIssueDialogOpen(true)}
            >
              <Award size={18} />
              Review &amp; Issue ({queue.length})
            </button>
          </div>
        </div>

        {/* Candidates Results Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
              {candidatesLoadedOnce
                ? `${candidates.length} student${candidates.length === 1 ? "" : "s"} shown${candidatesTotal > candidates.length ? ` (of ${candidatesTotal} matches)` : ""}`
                : "Candidate students"}
            </p>
            {eligibleVisibleCount > 0 && (
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-white px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/5"
                type="button"
                onClick={addAllEligibleToQueue}
              >
                <UserCheck size={14} />
                Add all {eligibleVisibleCount} eligible to list
              </button>
            )}
          </div>

          {loadingCandidates ? (
            <div className="flex h-36 items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
          ) : candidates.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No matching students found. Try adjusting your search or condition
              criteria.
            </p>
          ) : (
            <div className="max-h-96 overflow-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3">Fees</th>
                    <th className="px-4 py-3">Quizzes / Avg</th>
                    <th className="px-4 py-3">Attendance</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {candidates.map((c) => {
                    const inQueue = queueIds.has(c._id);

                    return (
                      <tr key={c._id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">
                            {c.firstName} {c.lastName}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {c.nationalId}
                            {c.email ? ` · ${c.email}` : ""}
                          </p>
                          {c.courseTitle && (
                            <span className="mt-1 inline-flex rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                              {c.courseCode ? `${c.courseCode} · ` : ""}
                              {c.courseTitle}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold uppercase text-emerald-800">
                            {c.status}
                          </span>
                          {!c.hasStudentAccount && (
                            <span className="mt-1 block text-[11px] font-semibold text-amber-700">
                              No student account
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold ${
                              c.feesSettled
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {c.feesSettled
                              ? "Settled"
                              : `Due $${c.amountDue.toFixed(2)}`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <span className="font-semibold">
                            {c.averageScore}%
                          </span>{" "}
                          <span className="text-slate-400">
                            ({c.completedQuizzes} quiz
                            {c.completedQuizzes === 1 ? "" : "zes"})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                          {c.attendanceRate}%
                        </td>
                        <td className="px-4 py-3 text-right">
                          {c.isCertified ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-800">
                              Certified ({c.certificateId})
                            </span>
                          ) : inQueue ? (
                            <button
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
                              type="button"
                              onClick={() => removeFromQueue(c._id)}
                            >
                              Added (Remove)
                            </button>
                          ) : (
                            <button
                              className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                              disabled={!c.hasStudentAccount}
                              title={
                                c.hasStudentAccount
                                  ? "Add student to certification list"
                                  : "Student must complete registration before certification"
                              }
                              type="button"
                              onClick={() => addToQueue(c)}
                            >
                              <Plus size={14} />
                              Add to list
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Issued Certificates Register */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Issued certificates ({total})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form
              className="relative"
              onSubmit={(e) => {
                e.preventDefault();
                setIssuedSearch(issuedSearchInput);
              }}
            >
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={15}
              />
              <input
                className="w-56 rounded-xl border border-slate-200 py-1.5 pl-9 pr-3 text-xs outline-none focus:ring-2 focus:ring-primary/30"
                placeholder="Filter issued…"
                type="search"
                value={issuedSearchInput}
                onChange={(e) => setIssuedSearchInput(e.target.value)}
              />
            </form>

            {selectedCertIds.length > 0 && (
              <button
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary/90 disabled:opacity-50"
                disabled={bulkDownloading}
                type="button"
                onClick={() => void handleBulkPdfDownload()}
              >
                {bulkDownloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                Download {selectedCertIds.length} A4 PDF
                {selectedCertIds.length === 1 ? "" : "s"}
              </button>
            )}

            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              disabled={rows.length === 0}
              type="button"
              onClick={handleExportCsv}
            >
              <FileSpreadsheet size={14} />
              Export CSV
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <p className="p-6 text-center text-sm text-secondary">{error}</p>
        ) : rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No certificates match your filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      aria-label="Select all certificates"
                      checked={
                        rows.length > 0 &&
                        selectedCertIds.length === rows.length
                      }
                      className="h-4 w-4 accent-primary"
                      type="checkbox"
                      onChange={toggleAllCerts}
                    />
                  </th>
                  <th className="px-4 py-3">Certificate ID</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">National ID</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const en = row.enrollmentId;
                  const name =
                    en?.firstName || en?.lastName
                      ? `${en?.firstName ?? ""} ${en?.lastName ?? ""}`.trim()
                      : "Student";
                  const issueDate = row.issueDate ?? new Date().toISOString();

                  return (
                    <tr key={row._id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <input
                          aria-label={`Select ${name}`}
                          checked={selectedCertIds.includes(row._id)}
                          className="h-4 w-4 accent-primary"
                          type="checkbox"
                          onChange={() => toggleCertSelection(row._id)}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">
                        {row.certificateId}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {name}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {en?.nationalId ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {row.issueDate
                          ? new Date(row.issueDate).toLocaleDateString()
                          : "—"}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-500">
                        {row.performanceSummary || "—"}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <IssuedCertificateActions
                          certificate={{
                            certificateId: row.certificateId,
                            issueDate,
                            performanceSummary: row.performanceSummary,
                            courseName: row.courseName,
                            certificateType: row.certificateType,
                            heldAt: row.heldAt,
                          }}
                          studentName={name}
                          templateKey={row._id}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Hidden offscreen A4 render targets for selected bulk PDF export */}
      {bulkDownloading &&
        selectedCertRows.map((row) => {
          const en = row.enrollmentId;
          const name =
            en?.firstName || en?.lastName
              ? `${en?.firstName ?? ""} ${en?.lastName ?? ""}`.trim()
              : "Student";

          return (
            <div
              key={`bulk-${row._id}`}
              className="fixed top-[200vh] left-[200vw] pointer-events-none opacity-0"
            >
              <CertificateTemplate
                certificateId={row.certificateId}
                certificateType={row.certificateType}
                courseName={row.courseName}
                heldAt={row.heldAt}
                issueDate={row.issueDate ?? new Date().toISOString()}
                performanceSummary={row.performanceSummary ?? ""}
                studentName={name}
                templateId={`bulk-cert-export-${row._id}`}
                variant="export"
              />
            </div>
          );
        })}

      <IssueCertificateDialog
        open={issueDialogOpen}
        recipients={queue}
        onClose={() => setIssueDialogOpen(false)}
        onIssued={(result) => {
          setIssueResult(result);
          const issuedIds = new Set(result.issued.map((i) => i.enrollmentId));
          const skippedIds = new Set(result.skipped.map((s) => s.enrollmentId));

          setQueue((prev) =>
            prev.filter(
              (item) =>
                !issuedIds.has(item.enrollmentId) &&
                !skippedIds.has(item.enrollmentId),
            ),
          );
          void loadIssued();
          void fetchCandidates();
        }}
        onRemoveRecipient={removeFromQueue}
      />
    </div>
  );
}
