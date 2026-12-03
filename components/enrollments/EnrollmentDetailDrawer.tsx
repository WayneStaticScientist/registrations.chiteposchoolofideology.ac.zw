"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  Eye,
  FileText,
  History,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Paperclip,
  Pencil,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  User,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import { CertificatePanel } from "@/components/enrollments/CertificatePanel";
import { RecordEnrollmentPayment } from "@/components/enrollments/RecordEnrollmentPayment";
import {
  ReversePaymentModal,
  type ReversiblePaymentTarget,
} from "@/components/payments/ReversePaymentModal";
import {
  downloadPaymentReceiptPdf,
  downloadStudentStatementPdf,
  formatExactDateTimeTable,
} from "@/lib/admin-documents";
import { formatPaymentAmountCell } from "@/lib/format-money";
import {
  formatPaymentChannelLabel,
  formatPaymentMethodLabel,
} from "@/lib/payment-labels";
import api, { getAssetUrl } from "@/services/api";

export type EnrollmentDocumentItem = {
  requirementKey: string;
  label: string;
  category: string;
  fileName: string;
  mimeType: string;
  size: number;
  url: string;
  uploadedAt: string;
};

type EnrollmentRow = {
  _id: string;
  firstName: string;
  lastName: string;
  nationalId: string;
  phoneNumber: string;
  email?: string;
  countryOfResidence: string;
  city: string;
  birthCity: string;
  status: string;
  createdAt: string;
  courseId?: { _id: string; code: string; title: string } | string | null;
  documents?: EnrollmentDocumentItem[];
  financials?: { totalBilled?: number; totalPaid?: number };
};

type FeeLine = {
  _id: string;
  name: string;
  amount: number;
  currency: string;
  description?: string;
  isMandatory?: boolean;
};

type PaymentRow = {
  _id: string;
  amount: number;
  status: string;
  reference: string;
  canReverify?: boolean;
  method?: string;
  payerPhone?: string;
  channel?: string;
  notes?: string;
  recordedByEmail?: string;
  reversedAt?: string;
  reversedByEmail?: string;
  reversalReason?: string;
  baseCurrencyCode?: string;
  originalAmount?: number;
  originalCurrencyCode?: string;
  exchangeRateToBase?: number;
  initiatedAt?: string;
  createdAt?: string;
  payedAt?: string;
};

type AuditChange = {
  field: string;
  before?: unknown;
  after?: unknown;
};

type AuditTimelineItem = {
  _id: string;
  action: string;
  category: string;
  severity: "info" | "warning" | "critical";
  actorType: "user" | "system" | "anonymous";
  actorName?: string;
  actorEmail?: string;
  summary: string;
  changes?: AuditChange[];
  createdAt: string;
};

type DetailPayload = {
  enrollment: EnrollmentRow;
  fees: FeeLine[];
  financials: {
    totalBilled: number;
    totalPaid: number;
    amountDue: number;
    paymentSatisfied: boolean;
  };
  payments: PaymentRow[];
  certificate: {
    certificateId: string;
    issueDate: string;
    performanceSummary?: string;
    courseName?: string;
    certificateType?: string;
    heldAt?: string;
  } | null;
  performance: {
    averageScore: string;
    completedQuizzes: number;
    attendanceRate?: number;
    hasStudentAccount: boolean;
  };
};

function formatAuditValue(val: unknown): string {
  if (val === undefined || val === null || val === "") return "—";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (Array.isArray(val)) return val.join(", ");
  if (typeof val === "object") return JSON.stringify(val);

  return String(val);
}

export function EnrollmentDetailDrawer({
  enrollmentId,
  onClose,
  onStatusUpdated,
}: {
  enrollmentId: string;
  onClose: () => void;
  onStatusUpdated: () => void;
}) {
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [timeline, setTimeline] = useState<AuditTimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [reverifyingId, setReverifyingId] = useState<string | null>(null);
  const [reverseTarget, setReverseTarget] =
    useState<ReversiblePaymentTarget | null>(null);
  const [paymentBanner, setPaymentBanner] = useState<string>("");
  const [expandedAuditIds, setExpandedAuditIds] = useState<
    Record<string, boolean>
  >({});
  const [editingDetails, setEditingDetails] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [editError, setEditError] = useState("");
  const [editSuccess, setEditSuccess] = useState("");
  const [previewDoc, setPreviewDoc] = useState<EnrollmentDocumentItem | null>(
    null,
  );
  const [editForm, setEditForm] = useState({
    firstName: "",
    lastName: "",
    nationalId: "",
    email: "",
    phoneNumber: "",
    countryOfResidence: "",
    city: "",
    birthCity: "",
    password: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [detailRes, auditRes] = await Promise.all([
        api.get(`/enrollments/admin/${enrollmentId}/detail`),
        api
          .get<{
            data: AuditTimelineItem[];
          }>(`/audit/entity/Enrollment/${enrollmentId}`)
          .catch(() => ({ data: { data: [] } })),
      ]);

      setDetail(detailRes.data.data);
      setTimeline(auditRes.data?.data ?? []);
    } catch (e) {
      console.error(e);
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [enrollmentId]);

  useEffect(() => {
    setEditingDetails(false);
    setEditError("");
    setEditSuccess("");
    void load();
  }, [load]);

  const startEditDetails = () => {
    if (!detail) return;
    setEditForm({
      firstName: detail.enrollment.firstName ?? "",
      lastName: detail.enrollment.lastName ?? "",
      nationalId: detail.enrollment.nationalId ?? "",
      email: detail.enrollment.email ?? "",
      phoneNumber: detail.enrollment.phoneNumber ?? "",
      countryOfResidence: detail.enrollment.countryOfResidence ?? "",
      city: detail.enrollment.city ?? "",
      birthCity: detail.enrollment.birthCity ?? "",
      password: "",
    });
    setEditError("");
    setEditSuccess("");
    setEditingDetails(true);
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingDetails) return;
    setEditError("");
    setEditSuccess("");

    const trimmedPassword = editForm.password.trim();

    if (trimmedPassword.length > 0 && trimmedPassword.length < 6) {
      setEditError("Password must be at least 6 characters.");

      return;
    }

    setSavingDetails(true);
    try {
      const payload = {
        firstName: editForm.firstName.trim(),
        lastName: editForm.lastName.trim(),
        nationalId: editForm.nationalId.trim(),
        email: editForm.email.trim(),
        phoneNumber: editForm.phoneNumber.trim(),
        countryOfResidence: editForm.countryOfResidence.trim(),
        city: editForm.city.trim(),
        birthCity: editForm.birthCity.trim(),
        ...(trimmedPassword ? { password: trimmedPassword } : {}),
      };
      const res = await api.patch<{ passwordUpdated?: boolean }>(
        `/enrollments/admin/${enrollmentId}/details`,
        payload,
      );

      setEditingDetails(false);
      setEditSuccess(
        res.data?.passwordUpdated
          ? "Student details and portal password updated."
          : "Student details updated.",
      );
      onStatusUpdated();
      await load();
    } catch (error: unknown) {
      const axiosErr = error as { response?: { data?: { error?: string } } };

      setEditError(
        axiosErr.response?.data?.error || "Failed to update student details.",
      );
    } finally {
      setSavingDetails(false);
    }
  };

  const handleUpdateStatus = async (status: string) => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      await api.patch(`/enrollments/${enrollmentId}/status`, { status });
      onStatusUpdated();
      await load();
      if (status === "rejected") onClose();
    } catch (error: unknown) {
      const axiosErr = error as { response?: { data?: { error?: string } } };

      alert(axiosErr.response?.data?.error || "Failed to update status.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleReverify = async (p: PaymentRow) => {
    setReverifyingId(p._id);
    setPaymentBanner("");
    try {
      const res = await api.post<{
        newStatus: string;
        paynowStatus?: string;
        balanceCredited?: boolean;
      }>(`/payments/admin/${p._id}/reverify`);
      const { newStatus, paynowStatus, balanceCredited } = res.data;

      setPaymentBanner(
        newStatus === "paid"
          ? `${p.reference}: confirmed via Paynow${balanceCredited ? " and balance updated" : ""}.`
          : `${p.reference}: Paynow reports "${paynowStatus ?? newStatus}".`,
      );
      onStatusUpdated();
      await load();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      setPaymentBanner(
        axiosErr.response?.data?.error || `Could not re-verify ${p.reference}.`,
      );
    } finally {
      setReverifyingId(null);
    }
  };

  const studentName = detail
    ? `${detail.enrollment.firstName} ${detail.enrollment.lastName}`
    : "";

  const handleStatementPdf = async () => {
    if (!detail) return;
    await downloadStudentStatementPdf({
      student: {
        name: studentName,
        nationalId: detail.enrollment.nationalId,
        email: detail.enrollment.email,
        phone: detail.enrollment.phoneNumber,
        location: `${detail.enrollment.city}, ${detail.enrollment.countryOfResidence}`,
        status: detail.enrollment.status,
        appliedAt: detail.enrollment.createdAt,
      },
      financials: detail.financials,
      fees: detail.fees,
      payments: detail.payments.map((p) => ({
        reference: p.reference,
        status: p.status,
        amount: p.amount,
        baseCurrencyCode: p.baseCurrencyCode,
        originalAmount: p.originalAmount,
        originalCurrencyCode: p.originalCurrencyCode,
        methodLabel: formatPaymentMethodLabel(p.method),
        payedAt: p.payedAt,
        initiatedAt: p.initiatedAt,
        createdAt: p.createdAt,
        reversalReason: p.reversalReason,
      })),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/40 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl animate-in slide-in-from-right duration-200">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Enrollment record
            </p>
            <h2 className="text-xl font-bold text-slate-900">
              {studentName || "…"}
            </h2>
          </div>
          <button
            aria-label="Close"
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
            type="button"
            onClick={onClose}
          >
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : !detail ? (
            <p className="text-center text-slate-500">
              Could not load enrollment detail.
            </p>
          ) : (
            <>
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase ${statusClass(detail.enrollment.status)}`}
                    >
                      {detail.enrollment.status}
                    </span>
                    <span className="text-xs text-slate-500">
                      Applied{" "}
                      {new Date(detail.enrollment.createdAt).toLocaleDateString(
                        undefined,
                        {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        },
                      )}
                    </span>
                  </div>
                  {!editingDetails && (
                    <button
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      type="button"
                      onClick={startEditDetails}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit details
                    </button>
                  )}
                </div>

                {editSuccess && !editingDetails && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                    {editSuccess}
                  </p>
                )}

                {editingDetails ? (
                  <form
                    className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    onSubmit={handleSaveDetails}
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Update Student Particulars
                      </h4>
                      <button
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                        type="button"
                        onClick={() => {
                          setEditingDetails(false);
                          setEditError("");
                        }}
                      >
                        Cancel
                      </button>
                    </div>

                    {editError && (
                      <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                        {editError}
                      </p>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          First name *
                        </label>
                        <input
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                          value={editForm.firstName}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              firstName: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Last name *
                        </label>
                        <input
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                          value={editForm.lastName}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              lastName: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          National ID *
                        </label>
                        <input
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm uppercase text-slate-900 focus:border-emerald-500 focus:outline-none"
                          value={editForm.nationalId}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              nationalId: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Email *
                        </label>
                        <input
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                          type="email"
                          value={editForm.email}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              email: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Phone number *
                        </label>
                        <input
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                          value={editForm.phoneNumber}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              phoneNumber: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Country of residence *
                        </label>
                        <input
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                          value={editForm.countryOfResidence}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              countryOfResidence: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          City *
                        </label>
                        <input
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                          value={editForm.city}
                          onChange={(e) =>
                            setEditForm((f) => ({ ...f, city: e.target.value }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Birth city *
                        </label>
                        <input
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                          value={editForm.birthCity}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              birthCity: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                          <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                          New portal password
                        </label>
                        <input
                          autoComplete="new-password"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 focus:border-emerald-500 focus:outline-none"
                          disabled={!detail.performance.hasStudentAccount}
                          placeholder={
                            detail.performance.hasStudentAccount
                              ? "Leave blank to keep existing password (min 6 chars)"
                              : "Student does not have a portal account yet"
                          }
                          type="password"
                          value={editForm.password}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              password: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        disabled={savingDetails}
                        type="button"
                        onClick={() => {
                          setEditingDetails(false);
                          setEditError("");
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        disabled={savingDetails}
                        type="submit"
                      >
                        {savingDetails ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Save details
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <InfoItem
                      icon={User}
                      label="National ID"
                      value={detail.enrollment.nationalId}
                    />
                    <InfoItem
                      icon={MapPin}
                      label="Location"
                      value={`${detail.enrollment.city}, ${detail.enrollment.countryOfResidence}`}
                    />
                    <InfoItem
                      icon={Phone}
                      label="Phone"
                      value={detail.enrollment.phoneNumber}
                    />
                    <InfoItem
                      icon={Mail}
                      label="Email"
                      value={detail.enrollment.email || "—"}
                    />
                    <InfoItem
                      icon={MapPin}
                      label="Birth City"
                      value={detail.enrollment.birthCity || "—"}
                    />
                    {detail.enrollment.courseId &&
                      typeof detail.enrollment.courseId === "object" && (
                        <InfoItem
                          icon={FileText}
                          label="Course Applied For"
                          value={`${detail.enrollment.courseId.code} — ${detail.enrollment.courseId.title}`}
                        />
                      )}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Paperclip className="text-primary" size={18} />
                    <h3 className="font-bold text-slate-800">
                      Submitted Documents &amp; Results
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {detail.enrollment.documents?.length ?? 0} file
                    {(detail.enrollment.documents?.length ?? 0) === 1
                      ? ""
                      : "s"}
                  </span>
                </div>
                <div className="p-4 bg-white">
                  {!detail.enrollment.documents ||
                  detail.enrollment.documents.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No supporting documents uploaded with this enrollment.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {detail.enrollment.documents.map((doc, idx) => {
                        const resolvedUrl = getAssetUrl(doc.url);
                        const sizeLabel =
                          doc.size >= 1024 * 1024
                            ? `${(doc.size / (1024 * 1024)).toFixed(2)} MB`
                            : `${Math.max(1, Math.round(doc.size / 1024))} KB`;

                        return (
                          <div
                            key={`${doc.requirementKey}-${idx}-${doc.url}`}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                                  {doc.label}
                                </span>
                                <span className="text-xs text-slate-400">
                                  {sizeLabel}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-sm font-medium text-slate-800">
                                {doc.fileName}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
                                type="button"
                                onClick={() => setPreviewDoc(doc)}
                              >
                                <Eye size={14} />
                                View
                              </button>
                              <a
                                className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/20"
                                download={doc.fileName}
                                href={resolvedUrl}
                                rel="noreferrer"
                                target="_blank"
                              >
                                <Download size={14} />
                                Download
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <CreditCard className="text-primary" size={18} />
                    <h3 className="font-bold text-slate-800">
                      Fees &amp; payments
                    </h3>
                  </div>
                  <button
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary"
                    type="button"
                    onClick={() => void handleStatementPdf()}
                  >
                    <FileText size={14} />
                    Statement PDF
                  </button>
                </div>
                <div className="grid gap-3 p-4 sm:grid-cols-3 bg-white border-b border-slate-100">
                  <Stat
                    label="Total billed"
                    value={detail.financials.totalBilled}
                  />
                  <Stat
                    accent
                    label="Paid"
                    value={detail.financials.totalPaid}
                  />
                  <Stat
                    label="Balance due"
                    value={detail.financials.amountDue}
                    warn={detail.financials.amountDue > 0}
                  />
                </div>
                <div className="p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Mandatory fee structure
                  </p>
                  {detail.fees.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No mandatory fees configured.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {detail.fees.map((fee) => (
                        <li
                          key={fee._id}
                          className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                        >
                          <span className="text-slate-700">{fee.name}</span>
                          <span className="font-semibold text-slate-900">
                            {fee.currency} {fee.amount.toFixed(2)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="border-t border-slate-100 p-4">
                  <RecordEnrollmentPayment
                    amountDue={detail.financials.amountDue}
                    enrollmentId={enrollmentId}
                    onRecorded={() => {
                      onStatusUpdated();
                      void load();
                    }}
                  />
                  {paymentBanner && (
                    <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900">
                      {paymentBanner}
                    </div>
                  )}
                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Payment history
                  </p>
                  {detail.payments.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No payments recorded yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left text-sm">
                        <thead className="text-xs uppercase text-slate-500">
                          <tr>
                            <th className="pb-2 pr-3">Reference</th>
                            <th className="pb-2 pr-3">Method</th>
                            <th className="pb-2 pr-3">Amount</th>
                            <th className="pb-2 pr-3">Status</th>
                            <th className="pb-2 pr-3">Date</th>
                            <th className="pb-2 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detail.payments.map((p) => (
                            <tr key={p._id} className="align-top">
                              <td className="py-2 pr-3 font-mono text-xs">
                                {p.reference}
                              </td>
                              <td className="py-2 pr-3 text-xs text-slate-600">
                                {formatPaymentMethodLabel(p.method)}
                                {p.notes ? (
                                  <span
                                    className="mt-0.5 block max-w-[9rem] truncate text-[10px] text-slate-400"
                                    title={p.notes}
                                  >
                                    {p.notes}
                                  </span>
                                ) : null}
                              </td>
                              <td className="py-2 pr-3">
                                {(() => {
                                  const cell = formatPaymentAmountCell({
                                    amount: p.amount,
                                    baseCurrencyCode: p.baseCurrencyCode,
                                    originalAmount: p.originalAmount,
                                    originalCurrencyCode:
                                      p.originalCurrencyCode,
                                    exchangeRateToBase: p.exchangeRateToBase,
                                  });

                                  return (
                                    <>
                                      <span
                                        className={`block font-semibold ${p.status === "reversed" ? "line-through text-slate-400" : ""}`}
                                      >
                                        {cell.primary}
                                      </span>
                                      {cell.secondary ? (
                                        <span className="text-[10px] text-slate-500">
                                          {cell.secondary}
                                        </span>
                                      ) : null}
                                    </>
                                  );
                                })()}
                              </td>
                              <td className="py-2 pr-3">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${paymentStatusClass(p.status)}`}
                                >
                                  {p.status}
                                </span>
                                {p.status === "reversed" && p.reversalReason ? (
                                  <span
                                    className="mt-1 block max-w-[9rem] text-[10px] text-slate-500"
                                    title={p.reversalReason}
                                  >
                                    {p.reversalReason}
                                  </span>
                                ) : null}
                              </td>
                              <td className="py-2 pr-3 text-xs text-slate-600">
                                {p.payedAt || p.createdAt
                                  ? new Date(
                                      p.payedAt || p.createdAt!,
                                    ).toLocaleString()
                                  : "—"}
                              </td>
                              <td className="py-2 text-right">
                                <div className="flex flex-wrap justify-end gap-1">
                                  <button
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/5"
                                    type="button"
                                    onClick={() =>
                                      void downloadPaymentReceiptPdf({
                                        reference: p.reference,
                                        status: p.status,
                                        amount: p.amount,
                                        baseCurrencyCode: p.baseCurrencyCode,
                                        originalAmount: p.originalAmount,
                                        originalCurrencyCode:
                                          p.originalCurrencyCode,
                                        exchangeRateToBase:
                                          p.exchangeRateToBase,
                                        methodLabel: formatPaymentMethodLabel(
                                          p.method,
                                        ),
                                        channelLabel: formatPaymentChannelLabel(
                                          p.channel,
                                        ),
                                        notes: p.notes,
                                        recordedByEmail: p.recordedByEmail,
                                        reversedAt: p.reversedAt,
                                        reversedByEmail: p.reversedByEmail,
                                        reversalReason: p.reversalReason,
                                        initiatedAt: p.initiatedAt,
                                        payedAt: p.payedAt,
                                        createdAt: p.createdAt,
                                        payer: {
                                          name: studentName,
                                          nationalId:
                                            detail.enrollment.nationalId,
                                          email: detail.enrollment.email,
                                          phone:
                                            p.payerPhone ||
                                            detail.enrollment.phoneNumber,
                                        },
                                      })
                                    }
                                  >
                                    <FileText size={11} />
                                    PDF
                                  </button>
                                  {p.status === "pending" && p.canReverify && (
                                    <button
                                      className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                                      disabled={reverifyingId === p._id}
                                      type="button"
                                      onClick={() => void handleReverify(p)}
                                    >
                                      {reverifyingId === p._id ? (
                                        <Loader2
                                          className="animate-spin"
                                          size={11}
                                        />
                                      ) : (
                                        <RefreshCw size={11} />
                                      )}
                                      Verify
                                    </button>
                                  )}
                                  {p.status === "paid" && (
                                    <button
                                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                      type="button"
                                      onClick={() =>
                                        setReverseTarget({
                                          _id: p._id,
                                          reference: p.reference,
                                          amount: p.amount,
                                          baseCurrencyCode: p.baseCurrencyCode,
                                          payerName: studentName,
                                          methodLabel: formatPaymentMethodLabel(
                                            p.method,
                                          ),
                                        })
                                      }
                                    >
                                      <RotateCcw size={11} />
                                      Reverse
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-800">Academic summary</h3>
                  <Link
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary transition hover:bg-primary hover:text-white"
                    href={`/enrollments/${enrollmentId}/academics`}
                    onClick={onClose}
                  >
                    <Activity size={14} />
                    Heatmap &amp; all quizzes
                  </Link>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 text-sm">
                  <div>
                    <p className="text-slate-500">Student account</p>
                    <p className="font-semibold text-slate-800">
                      {detail.performance.hasStudentAccount
                        ? "Registered"
                        : "Not registered"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Average quiz score</p>
                    <p className="font-semibold text-primary">
                      {detail.performance.averageScore}%
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Quizzes completed</p>
                    <p className="font-semibold text-slate-800">
                      {detail.performance.completedQuizzes}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Live attendance</p>
                    <p className="font-semibold text-slate-800">
                      {detail.performance.attendanceRate ?? 0}%
                    </p>
                  </div>
                </div>
              </section>

              {(detail.enrollment.status === "accepted" ||
                detail.enrollment.status === "registered") && (
                <CertificatePanel
                  amountDue={detail.financials.amountDue}
                  courseTitle={
                    detail.enrollment.courseId &&
                    typeof detail.enrollment.courseId === "object"
                      ? detail.enrollment.courseId.title
                      : undefined
                  }
                  enrollmentId={enrollmentId}
                  enrollmentStatus={detail.enrollment.status}
                  initialCertificate={detail.certificate}
                  initialPerformance={detail.performance}
                  nationalId={detail.enrollment.nationalId}
                  studentName={studentName}
                  onIssued={() => {
                    onStatusUpdated();
                    void load();
                  }}
                />
              )}

              <section className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <History className="text-primary" size={18} />
                  <h3 className="font-bold text-slate-800">
                    Activity &amp; audit trail
                  </h3>
                </div>
                <div className="p-4">
                  {timeline.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No audit events recorded for this enrollment yet.
                    </p>
                  ) : (
                    <ol className="relative space-y-4 border-l border-slate-200 pl-4">
                      {timeline.map((item) => {
                        const when = formatExactDateTimeTable(item.createdAt);
                        const hasChanges = Boolean(
                          item.changes && item.changes.length > 0,
                        );
                        const isExpanded = Boolean(expandedAuditIds[item._id]);
                        const dotColor =
                          item.severity === "critical"
                            ? "bg-rose-500"
                            : item.severity === "warning"
                              ? "bg-amber-500"
                              : "bg-emerald-500";

                        return (
                          <li key={item._id} className="relative text-sm">
                            <span
                              aria-hidden
                              className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${dotColor}`}
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                              <span className="font-semibold text-slate-700">
                                {item.actorName ||
                                  item.actorEmail ||
                                  (item.actorType === "system"
                                    ? "System"
                                    : "Applicant")}
                              </span>
                              <span>
                                {when.date} {when.time}
                              </span>
                            </div>
                            <p className="mt-0.5 text-slate-800">
                              {item.summary}
                            </p>
                            {hasChanges && (
                              <div className="mt-1">
                                <button
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                                  type="button"
                                  onClick={() =>
                                    setExpandedAuditIds((prev) => ({
                                      ...prev,
                                      [item._id]: !prev[item._id],
                                    }))
                                  }
                                >
                                  {isExpanded ? (
                                    <ChevronUp size={12} />
                                  ) : (
                                    <ChevronDown size={12} />
                                  )}
                                  {item.changes!.length} field change
                                  {item.changes!.length === 1 ? "" : "s"}
                                </button>
                                {isExpanded && (
                                  <div className="mt-1.5 space-y-1 rounded-lg bg-slate-50 p-2 text-xs">
                                    {item.changes!.map((ch, idx) => (
                                      <div
                                        key={`${item._id}-${ch.field}-${idx}`}
                                      >
                                        <span className="font-mono font-semibold text-slate-700">
                                          {ch.field}:
                                        </span>{" "}
                                        <span className="text-slate-500">
                                          {formatAuditValue(ch.before)}
                                        </span>{" "}
                                        →{" "}
                                        <span className="font-medium text-slate-900">
                                          {formatAuditValue(ch.after)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              </section>
            </>
          )}
        </div>

        {detail?.enrollment.status === "pending" && (
          <div className="flex gap-3 border-t border-slate-200 p-4">
            <button
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-50 py-3 font-bold text-red-600 hover:bg-red-100 disabled:opacity-50"
              disabled={isUpdating}
              type="button"
              onClick={() => void handleUpdateStatus("rejected")}
            >
              <XCircle size={20} /> Decline
            </button>
            <button
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-3 font-bold text-white hover:bg-primary/90 disabled:opacity-50"
              disabled={isUpdating}
              type="button"
              onClick={() => void handleUpdateStatus("accepted")}
            >
              <CheckCircle size={20} /> Accept
            </button>
          </div>
        )}
      </div>

      <ReversePaymentModal
        payment={reverseTarget}
        onClose={() => setReverseTarget(null)}
        onReversed={() => {
          setPaymentBanner(
            `Payment ${reverseTarget?.reference ?? ""} reversed and balance updated.`,
          );
          onStatusUpdated();
          void load();
        }}
      />

      {previewDoc && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            role="presentation"
            onClick={() => setPreviewDoc(null)}
          />
          <div
            aria-modal="true"
            className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            role="dialog"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide text-primary">
                  {previewDoc.label}
                </p>
                <p className="truncate text-sm font-semibold text-slate-800">
                  {previewDoc.fileName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  download={previewDoc.fileName}
                  href={getAssetUrl(previewDoc.url)}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Download size={14} />
                  Download
                </a>
                <button
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
              {previewDoc.mimeType.startsWith("image/") ? (
                <img
                  alt={previewDoc.fileName}
                  className="max-h-[75vh] max-w-full rounded-lg object-contain shadow"
                  src={getAssetUrl(previewDoc.url)}
                />
              ) : previewDoc.mimeType === "application/pdf" ||
                previewDoc.fileName.toLowerCase().endsWith(".pdf") ? (
                <iframe
                  className="h-[75vh] w-full rounded-lg border border-slate-200 bg-white"
                  src={getAssetUrl(previewDoc.url)}
                  title={previewDoc.fileName}
                />
              ) : (
                <div className="text-center space-y-3 py-12">
                  <FileText className="mx-auto text-slate-400" size={40} />
                  <p className="text-sm font-medium text-slate-700">
                    Preview is not available for this file type (
                    {previewDoc.mimeType || "file"}).
                  </p>
                  <a
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white"
                    href={getAssetUrl(previewDoc.url)}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <Download size={16} />
                    Open / Download File
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoItem({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
        <Icon size={14} /> {label}
      </div>
      <p className="font-semibold text-slate-900 break-all">{value}</p>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
  warn,
}: {
  label: string;
  value: number;
  accent?: boolean;
  warn?: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p
        className={`text-xl font-bold ${warn ? "text-amber-600" : accent ? "text-primary" : "text-slate-800"}`}
      >
        ${value.toFixed(2)}
      </p>
    </div>
  );
}

function statusClass(status: string) {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800";
    case "accepted":
    case "registered":
      return "bg-emerald-100 text-emerald-800";
    case "rejected":
      return "bg-red-100 text-red-800";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

function paymentStatusClass(status: string) {
  if (status === "paid") return "bg-emerald-100 text-emerald-800";
  if (status === "pending") return "bg-amber-100 text-amber-800";
  if (status === "reversed") return "bg-slate-200 text-slate-700";

  return "bg-red-100 text-red-800";
}
