"use client";

import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

import { CertificateA4Preview } from "@/components/CertificateTemplate";
import api from "@/services/api";

export type CertificateRecipient = {
  enrollmentId: string;
  studentName: string;
  nationalId: string;
  status?: string;
  courseId?: string;
  courseCode?: string;
  courseTitle?: string;
  amountDue?: number;
  averageScore?: string | number;
  completedQuizzes?: number;
  attendanceRate?: number;
  hasStudentAccount?: boolean;
};

export type BulkIssueResponse = {
  issued: Array<{
    enrollmentId: string;
    studentName: string;
    nationalId: string;
    certificateId: string;
    issueDate: string;
  }>;
  skipped: Array<{
    enrollmentId: string;
    studentName?: string;
    nationalId?: string;
    certificateId?: string;
    reason: string;
  }>;
  failed: Array<{
    enrollmentId: string;
    studentName?: string;
    nationalId?: string;
    reason: string;
  }>;
  summary: {
    requested: number;
    issuedCount: number;
    skippedCount: number;
    failedCount: number;
  };
};

function todayLocalDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}

export function IssueCertificateDialog({
  open,
  recipients,
  onRemoveRecipient,
  onClose,
  onIssued,
}: {
  open: boolean;
  recipients: CertificateRecipient[];
  onRemoveRecipient?: (enrollmentId: string) => void;
  onClose: () => void;
  onIssued: (result: BulkIssueResponse) => void;
}) {
  const [courseName, setCourseName] = useState("");
  const [useEnrolledCourse, setUseEnrolledCourse] = useState(true);
  const [certificateType, setCertificateType] = useState("ATTENDANCE");
  const [heldAt, setHeldAt] = useState("Harare Campus");
  const [issueDate, setIssueDate] = useState(todayLocalDate);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previewIdx, setPreviewIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setConfirmed(false);
      setError("");
      setPreviewIdx(0);
      const distinctTitles = Array.from(
        new Set(recipients.map((r) => r.courseTitle?.trim()).filter(Boolean)),
      );

      if (distinctTitles.length === 1 && distinctTitles[0]) {
        setCourseName(distinctTitles[0]);
        setUseEnrolledCourse(true);
      } else if (distinctTitles.length > 1) {
        setCourseName("");
        setUseEnrolledCourse(true);
      } else {
        setCourseName("");
        setUseEnrolledCourse(false);
      }
    }
  }, [open, recipients]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open || recipients.length === 0) return null;

  const safeIdx = Math.min(previewIdx, recipients.length - 1);
  const previewStudent = recipients[safeIdx] ?? recipients[0];
  const isBulk = recipients.length > 1;

  const owingCount = recipients.filter((r) => (r.amountDue ?? 0) > 0).length;
  const noAccountCount = recipients.filter(
    (r) => r.hasStudentAccount === false,
  ).length;
  const zeroQuizCount = recipients.filter(
    (r) => r.completedQuizzes !== undefined && r.completedQuizzes === 0,
  ).length;

  const handleConfirmIssue = async () => {
    if (!confirmed || busy) return;
    setBusy(true);
    setError("");

    const resolvedPreviewCourseName = useEnrolledCourse
      ? previewStudent.courseTitle?.trim() ||
        courseName.trim() ||
        "CHITEPO SCHOOL OF IDEOLOGY PROGRAMME"
      : courseName.trim() ||
        previewStudent.courseTitle?.trim() ||
        "CHITEPO SCHOOL OF IDEOLOGY PROGRAMME";

    const payload = {
      ...(useEnrolledCourse
        ? { useEnrolledCourseName: true }
        : { courseName: courseName.trim() || undefined }),
      certificateType: certificateType.trim() || "ATTENDANCE",
      heldAt: heldAt.trim() || "Harare Campus",
      issueDate: issueDate
        ? new Date(`${issueDate}T12:00:00`).toISOString()
        : undefined,
    };

    try {
      if (recipients.length === 1) {
        const target = recipients[0];
        const res = await api.post<{
          certificateId: string;
          issueDate?: string;
        }>(`/certificates/offer/${target.enrollmentId}`, payload);

        onIssued({
          issued: [
            {
              enrollmentId: target.enrollmentId,
              studentName: target.studentName,
              nationalId: target.nationalId,
              certificateId: res.data.certificateId,
              issueDate: res.data.issueDate ?? new Date().toISOString(),
            },
          ],
          skipped: [],
          failed: [],
          summary: {
            requested: 1,
            issuedCount: 1,
            skippedCount: 0,
            failedCount: 0,
          },
        });
      } else {
        const res = await api.post<BulkIssueResponse>(
          "/certificates/admin/bulk-offer",
          {
            enrollmentIds: recipients.map((r) => r.enrollmentId),
            ...payload,
          },
        );

        onIssued(res.data);
      }
      onClose();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      setError(
        axiosErr.response?.data?.error ||
          "Could not issue certificate(s). Ensure student accounts are registered.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-2 sm:p-4"
      role="presentation"
    >
      <button
        aria-label="Close issue certificate dialog"
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
        type="button"
        onClick={() => {
          if (!busy) onClose();
        }}
      />

      <div
        aria-labelledby="issue-cert-dialog-title"
        aria-modal="true"
        className="relative flex max-h-[95vh] w-[96vw] max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-emerald-950 px-6 py-5 text-white">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
              <Award size={26} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">
                Official Credential Issuance
              </p>
              <h2
                className="text-xl font-black tracking-tight sm:text-2xl"
                id="issue-cert-dialog-title"
              >
                {isBulk
                  ? `Issue Official Certificates (${recipients.length} Students)`
                  : `Issue Official Certificate — ${previewStudent.studentName}`}
              </h2>
              <p className="mt-0.5 text-xs text-emerald-200/80">
                Review the recipient eligibility, certificate wording, and full
                A4 preview before confirming. Issued certificates are
                permanently logged.
              </p>
            </div>
          </div>

          <button
            aria-label="Close"
            className="rounded-xl p-2 text-emerald-200 hover:bg-emerald-900 hover:text-white disabled:opacity-50"
            disabled={busy}
            type="button"
            onClick={onClose}
          >
            <X size={24} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left side: Recipients & Editable Fields */}
            <div className="space-y-5 lg:col-span-5">
              {(owingCount > 0 || noAccountCount > 0 || zeroQuizCount > 0) && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                  <p className="flex items-center gap-2 font-bold text-amber-900">
                    <AlertTriangle
                      className="shrink-0 text-amber-600"
                      size={16}
                    />
                    Eligibility checks to review
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {noAccountCount > 0 && (
                      <li>
                        <strong>{noAccountCount}</strong> student
                        {noAccountCount === 1 ? "" : "s"} without a registered
                        student account (issuance will fail for unregistered
                        accounts).
                      </li>
                    )}
                    {owingCount > 0 && (
                      <li>
                        <strong>{owingCount}</strong> student
                        {owingCount === 1 ? "" : "s"} still have an outstanding
                        fee balance.
                      </li>
                    )}
                    {zeroQuizCount > 0 && (
                      <li>
                        <strong>{zeroQuizCount}</strong> student
                        {zeroQuizCount === 1 ? "" : "s"} have 0 completed
                        quizzes.
                      </li>
                    )}
                  </ul>
                </div>
              )}

              <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Recipient{isBulk ? `s (${recipients.length})` : ""}
                  </h3>
                  {isBulk && (
                    <span className="text-xs text-slate-500">
                      Click a student to preview their A4 layout
                    </span>
                  )}
                </div>

                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {recipients.map((r, idx) => (
                    <div
                      key={r.enrollmentId}
                      className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs transition ${
                        idx === safeIdx
                          ? "border-primary bg-white shadow-sm ring-1 ring-primary/20"
                          : "border-slate-200 bg-white/80 hover:border-slate-300"
                      }`}
                    >
                      <button
                        className="min-w-0 flex-1 text-left focus:outline-none"
                        type="button"
                        onClick={() => setPreviewIdx(idx)}
                      >
                        <p className="truncate text-sm font-bold text-slate-900">
                          {r.studentName}
                        </p>
                        <p className="font-mono text-slate-500">
                          {r.nationalId}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {r.courseTitle && (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                              {r.courseTitle}
                            </span>
                          )}
                          {r.status && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                              {r.status}
                            </span>
                          )}
                          {r.amountDue !== undefined && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                r.amountDue > 0
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {r.amountDue > 0
                                ? `Due $${r.amountDue.toFixed(2)}`
                                : "Fees settled"}
                            </span>
                          )}
                          {r.averageScore !== undefined && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              Quiz: {r.averageScore}% ({r.completedQuizzes ?? 0}
                              )
                            </span>
                          )}
                          {r.attendanceRate !== undefined && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              Att: {r.attendanceRate}%
                            </span>
                          )}
                        </div>
                      </button>
                      {isBulk && onRemoveRecipient && (
                        <button
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove from list"
                          type="button"
                          onClick={() => onRemoveRecipient(r.enrollmentId)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Certificate details
                </h3>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    checked={useEnrolledCourse}
                    className="h-4 w-4 accent-primary"
                    type="checkbox"
                    onChange={(e) => setUseEnrolledCourse(e.target.checked)}
                  />
                  Use each student&apos;s enrolled Course Name automatically
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-bold text-slate-600">
                    Course / Programme title{" "}
                    {useEnrolledCourse ? "(preview / override)" : ""}
                  </span>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold uppercase outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20 disabled:opacity-70"
                    disabled={useEnrolledCourse}
                    placeholder="Enter course title for certificate"
                    type="text"
                    value={
                      useEnrolledCourse
                        ? previewStudent.courseTitle ||
                          courseName ||
                          "Student's Enrolled Course"
                        : courseName
                    }
                    onChange={(e) => setCourseName(e.target.value)}
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="mb-1 block font-bold text-slate-600">
                      Certificate type
                    </span>
                    <select
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold outline-none focus:border-primary focus:bg-white"
                      value={certificateType}
                      onChange={(e) => setCertificateType(e.target.value)}
                    >
                      <option value="ATTENDANCE">ATTENDANCE</option>
                      <option value="COMPLETION">COMPLETION</option>
                      <option value="MERIT">MERIT</option>
                      <option value="PARTICIPATION">PARTICIPATION</option>
                    </select>
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block font-bold text-slate-600">
                      Issue date
                    </span>
                    <input
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-primary focus:bg-white"
                      type="date"
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                    />
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block font-bold text-slate-600">
                    Held at / Venue
                  </span>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
                    type="text"
                    value={heldAt}
                    onChange={(e) => setHeldAt(e.target.value)}
                  />
                </label>
              </section>
            </div>

            {/* Right side: Full-bleed Live A4 Preview */}
            <div className="flex flex-col space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Live A4 Landscape Preview (297 × 210 mm)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Showing:{" "}
                    <strong className="text-slate-800">
                      {previewStudent.studentName}
                    </strong>{" "}
                    ({previewStudent.nationalId})
                  </p>
                </div>
                {isBulk && (
                  <div className="flex items-center gap-1.5">
                    <button
                      aria-label="Previous recipient"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      disabled={safeIdx <= 0}
                      type="button"
                      onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="text-xs font-semibold text-slate-600">
                      {safeIdx + 1} / {recipients.length}
                    </span>
                    <button
                      aria-label="Next recipient"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      disabled={safeIdx >= recipients.length - 1}
                      type="button"
                      onClick={() =>
                        setPreviewIdx((i) =>
                          Math.min(recipients.length - 1, i + 1),
                        )
                      }
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-100 p-3 sm:p-4">
                <CertificateA4Preview
                  certificateId="CERT-PREVIEW"
                  certificateType={certificateType.trim() || "ATTENDANCE"}
                  courseName={
                    useEnrolledCourse
                      ? previewStudent.courseTitle?.trim() ||
                        courseName.trim() ||
                        "CHITEPO SCHOOL OF IDEOLOGY PROGRAMME"
                      : courseName.trim() ||
                        previewStudent.courseTitle?.trim() ||
                        "CHITEPO SCHOOL OF IDEOLOGY PROGRAMME"
                  }
                  heldAt={heldAt.trim() || "Harare Campus"}
                  issueDate={
                    issueDate
                      ? new Date(`${issueDate}T12:00:00`).toISOString()
                      : new Date().toISOString()
                  }
                  studentName={previewStudent.studentName}
                  templateId="issue-dialog-a4-preview"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-4 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
            <input
              checked={confirmed}
              className="mt-0.5 h-5 w-5 shrink-0 rounded accent-primary"
              type="checkbox"
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>
              <strong className="text-slate-900">Confirm issuance:</strong> I
              have verified the recipient{isBulk ? "s" : ""}, spelling, and
              certificate details above.
            </span>
          </label>

          <div className="flex shrink-0 items-center justify-end gap-3">
            <button
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              disabled={busy}
              type="button"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!confirmed || busy}
              type="button"
              onClick={() => void handleConfirmIssue()}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 size={18} />
              )}
              {busy
                ? "Issuing…"
                : isBulk
                  ? `Confirm & Issue ${recipients.length} Certificates`
                  : "Confirm & Issue Certificate"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
