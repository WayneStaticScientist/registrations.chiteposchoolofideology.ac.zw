"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Globe,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

import { EnrollmentDetailDrawer } from "@/components/enrollments/EnrollmentDetailDrawer";
import {
  downloadAuditLogReportPdf,
  formatExactDateTime,
  formatExactDateTimeTable,
} from "@/lib/admin-documents";
import { exportToCsv } from "@/lib/csv-export";
import api from "@/services/api";

type AuditChange = {
  field: string;
  before?: unknown;
  after?: unknown;
};

type AuditLogEntry = {
  _id: string;
  action: string;
  category: string;
  severity: "info" | "warning" | "critical";
  actorType: "user" | "system" | "anonymous";
  actorId?: string;
  actorEmail?: string;
  actorName?: string;
  actorRoles?: string[];
  targetType?: string;
  targetId?: string;
  targetLabel?: string;
  summary: string;
  changes?: AuditChange[];
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  country?: string;
  countryCode?: string;
  city?: string;
  userAgent?: string;
  origin?: string;
  createdAt: string;
};

type ActorFilterOption = {
  id: string;
  email: string;
  name: string;
  roles: string[];
};

type AuditLogsResponse = {
  data: AuditLogEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: {
    totalMatching: number;
    eventsToday: number;
    loginsToday: number;
    failedLoginsToday: number;
    criticalToday: number;
  };
  filters: {
    actors: ActorFilterOption[];
    actions: string[];
  };
};

const CATEGORIES = [
  { value: "", label: "All categories" },
  { value: "auth", label: "Authentication" },
  { value: "enrollment", label: "Enrollments" },
  { value: "payment", label: "Payments" },
  { value: "fee", label: "Fee structures" },
  { value: "currency", label: "Currencies" },
  { value: "certificate", label: "Certificates" },
  { value: "staff", label: "Staff & roles" },
  { value: "system", label: "System" },
];

function categoryBadgeClass(category: string) {
  switch (category) {
    case "auth":
      return "bg-indigo-100 text-indigo-800";
    case "enrollment":
      return "bg-emerald-100 text-emerald-800";
    case "payment":
      return "bg-amber-100 text-amber-900";
    case "fee":
      return "bg-teal-100 text-teal-800";
    case "currency":
      return "bg-cyan-100 text-cyan-800";
    case "certificate":
      return "bg-violet-100 text-violet-800";
    case "staff":
      return "bg-purple-100 text-purple-800";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

function severityDotClass(severity: AuditLogEntry["severity"]) {
  if (severity === "critical") return "bg-rose-500";
  if (severity === "warning") return "bg-amber-500";

  return "bg-emerald-500";
}

function actorLabel(entry: AuditLogEntry) {
  if (entry.actorType === "system") return entry.actorName || "System";
  if (entry.actorType === "anonymous") {
    return entry.actorName || entry.actorEmail || "Anonymous";
  }

  return entry.actorName || entry.actorEmail || "Unknown user";
}

function formatValue(val: unknown): string {
  if (val === undefined || val === null || val === "") return "—";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (Array.isArray(val)) return val.join(", ");
  if (typeof val === "object") return JSON.stringify(val);

  return String(val);
}

function enrollmentIdFromAudit(entry: AuditLogEntry): string | null {
  if (entry.targetType === "Enrollment" && entry.targetId) {
    return entry.targetId;
  }
  const metaId = entry.metadata?.enrollmentId;

  if (typeof metaId === "string" && metaId.trim()) {
    return metaId.trim();
  }

  return null;
}

export default function AuditLogsPage() {
  const [rows, setRows] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [action, setAction] = useState("");
  const [severity, setSeverity] = useState("");
  const [actorId, setActorId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 1,
  });
  const [summary, setSummary] = useState({
    totalMatching: 0,
    eventsToday: 0,
    loginsToday: 0,
    failedLoginsToday: 0,
    criticalToday: 0,
  });
  const [actors, setActors] = useState<ActorFilterOption[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [inspected, setInspected] = useState<AuditLogEntry | null>(null);
  const [drawerEnrollmentId, setDrawerEnrollmentId] = useState<string | null>(
    null,
  );

  const buildParams = useCallback(() => {
    return {
      q: q.trim() || undefined,
      category: category || undefined,
      action: action || undefined,
      severity: severity || undefined,
      actorId: actorId || undefined,
      from: from || undefined,
      to: to || undefined,
    };
  }, [q, category, action, severity, actorId, from, to]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<AuditLogsResponse>("/audit/logs", {
        params: {
          ...buildParams(),
          page,
          limit: 50,
        },
      });

      setRows(res.data.data ?? []);
      setPagination(res.data.pagination);
      setSummary(res.data.summary);
      setActors(res.data.filters?.actors ?? []);
      setActions(res.data.filters?.actions ?? []);
    } catch (err) {
      console.error("Failed to fetch audit logs", err);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [buildParams, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) setPage(1);
    else void load();
  };

  const resetFilters = () => {
    setQ("");
    setCategory("");
    setAction("");
    setSeverity("");
    setActorId("");
    setFrom("");
    setTo("");
    setPage(1);
  };

  const filterNote = [
    q.trim() ? `Search: "${q.trim()}"` : null,
    category ? `Category: ${category}` : null,
    action ? `Action: ${action}` : null,
    severity ? `Severity: ${severity}` : null,
    from || to ? `Dates: ${from || "…"} – ${to || "…"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const res = await api.get<{ data: AuditLogEntry[] }>(
        "/audit/logs/export",
        {
          params: { ...buildParams(), limit: 2000 },
        },
      );

      exportToCsv(
        `Audit_logs_${new Date().toISOString().slice(0, 10)}.csv`,
        [
          "Timestamp",
          "Actor",
          "Actor Email",
          "Actor Type",
          "Roles",
          "Category",
          "Action",
          "Severity",
          "Target Type",
          "Target Label",
          "Target ID",
          "Summary",
          "Changes",
          "Country",
          "City",
          "IP Address",
        ],
        (res.data.data ?? []).map((entry) => [
          new Date(entry.createdAt).toISOString(),
          actorLabel(entry),
          entry.actorEmail ?? "",
          entry.actorType,
          (entry.actorRoles ?? []).join("+"),
          entry.category,
          entry.action,
          entry.severity,
          entry.targetType ?? "",
          entry.targetLabel ?? "",
          entry.targetId ?? "",
          entry.summary,
          entry.changes
            ? entry.changes
                .map(
                  (c) =>
                    `${c.field}: ${formatValue(c.before)} -> ${formatValue(c.after)}`,
                )
                .join("; ")
            : "",
          entry.country ?? "",
          entry.city ?? "",
          entry.ipAddress ?? "",
        ]),
      );
    } catch {
      alert("Could not export audit logs CSV.");
    } finally {
      setExportingCsv(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await api.get<{ data: AuditLogEntry[] }>(
        "/audit/logs/export",
        {
          params: { ...buildParams(), limit: 2000 },
        },
      );

      await downloadAuditLogReportPdf(
        (res.data.data ?? []).map((entry) => ({
          createdAt: entry.createdAt,
          actorLabel: entry.actorEmail
            ? `${actorLabel(entry)} (${entry.actorEmail})`
            : actorLabel(entry),
          category: entry.category,
          action: entry.action,
          severity: entry.severity,
          targetLabel: entry.targetLabel || entry.targetId,
          summary: entry.summary,
          ipAddress: entry.ipAddress,
          country: entry.country,
          city: entry.city,
        })),
        filterNote || "All audit events",
      );
    } catch {
      alert("Could not generate audit log PDF.");
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Administration
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-3xl font-black text-slate-900">
            <ShieldCheck className="text-primary" size={30} />
            System audit logs
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Immutable record of sign-ins, enrollment approvals and rejections,
            payment recordings and reversals, fee amendments, certificates, and
            staff updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-bold text-zinc-700 shadow-sm hover:bg-zinc-50 disabled:opacity-50"
            disabled={loading || summary.totalMatching === 0 || exportingCsv}
            type="button"
            onClick={() => void handleExportCsv()}
          >
            {exportingCsv ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet size={16} />
            )}
            Export CSV
          </button>
          <button
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary/90 disabled:opacity-50"
            disabled={loading || summary.totalMatching === 0 || exportingPdf}
            type="button"
            onClick={() => void handleExportPdf()}
          >
            {exportingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download size={16} />
            )}
            Download PDF
          </button>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">
            Matching events
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {summary.totalMatching}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Total matching current filter
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-primary">
            Events today
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {summary.eventsToday}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {summary.criticalToday > 0
              ? `${summary.criticalToday} critical today`
              : "Recorded since midnight"}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
            Sign-ins today
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {summary.loginsToday}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Successful authentications
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-600">
            Failed sign-ins today
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {summary.failedLoginsToday}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Invalid credentials attempts
          </p>
        </div>
      </section>

      <form
        className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
        onSubmit={applyFilters}
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
              size={18}
            />
            <input
              className="w-full rounded-xl border border-zinc-200 py-2.5 pl-10 pr-3 text-sm"
              placeholder="Search actor, summary, target, action, IP, country, city…"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">Category</label>
            <select
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">Action</label>
            <select
              className="mt-1 block max-w-[13rem] rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            >
              <option value="">All actions</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">Severity</label>
            <select
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              <option value="">All</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">Actor</label>
            <select
              className="mt-1 block max-w-[14rem] rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
            >
              <option value="">All actors</option>
              <option value="__system__">System / Webhooks</option>
              <option value="__anonymous__">Anonymous / Applicants</option>
              {actors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">From</label>
            <input
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">To</label>
            <input
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button
              className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white"
              type="submit"
            >
              Apply
            </button>
            <button
              className="rounded-xl border border-zinc-200 px-3 py-2.5 text-sm font-semibold text-zinc-600 hover:bg-zinc-50"
              type="button"
              onClick={resetFilters}
            >
              Reset
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-200 py-16 text-center text-zinc-500">
          No audit events match your filters.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[70rem] text-left text-sm">
              <thead className="bg-zinc-50 text-xs font-bold uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">When (exact)</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Category / Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Location / IP</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map((row) => {
                  const when = formatExactDateTimeTable(row.createdAt);

                  return (
                    <tr
                      key={row._id}
                      className="cursor-pointer align-top hover:bg-zinc-50/80"
                      onClick={() => setInspected(row)}
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs leading-snug text-zinc-700">
                        <span className="flex items-center gap-1.5 font-medium">
                          <span
                            className={`h-2 w-2 rounded-full ${severityDotClass(row.severity)}`}
                          />
                          {when.date}
                        </span>
                        {when.time ? (
                          <span className="block pl-3.5 text-zinc-500">
                            {when.time}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {actorLabel(row)}
                        </p>
                        {row.actorEmail &&
                          row.actorEmail !== actorLabel(row) && (
                            <p className="text-xs text-zinc-500">
                              {row.actorEmail}
                            </p>
                          )}
                        {row.actorRoles && row.actorRoles.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {row.actorRoles.map((r) => (
                              <span
                                key={r}
                                className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-zinc-600"
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${categoryBadgeClass(row.category)}`}
                        >
                          {row.category}
                        </span>
                        <p className="mt-1 font-mono text-xs text-zinc-600">
                          {row.action}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {row.targetLabel || row.targetId ? (
                          <>
                            <span className="block font-semibold text-slate-800">
                              {row.targetLabel || row.targetId}
                            </span>
                            {row.targetType ? (
                              <span className="text-zinc-400">
                                {row.targetType}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="max-w-sm px-4 py-3 text-xs text-slate-700">
                        <p>{row.summary}</p>
                        {row.changes && row.changes.length > 0 && (
                          <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {row.changes.length} field change
                            {row.changes.length === 1 ? "" : "s"}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        {row.city || row.country ? (
                          <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                            <MapPin
                              className="shrink-0 text-primary"
                              size={12}
                            />
                            <span>
                              {[row.city, row.country]
                                .filter(Boolean)
                                .join(", ")}
                            </span>
                          </div>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                          {row.ipAddress || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/5"
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspected(row);
                          }}
                        >
                          <Eye size={13} />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-zinc-500">
            Page {pagination.page} of {pagination.totalPages} (
            {pagination.total} events)
          </p>
          <div className="flex gap-2">
            <button
              className="rounded-lg border border-zinc-200 px-3 py-1.5 disabled:opacity-40"
              disabled={page <= 1}
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              className="rounded-lg border border-zinc-200 px-3 py-1.5 disabled:opacity-40"
              disabled={page >= pagination.totalPages}
              type="button"
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {inspected && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          role="presentation"
        >
          <button
            aria-label="Close audit event inspector"
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            type="button"
            onClick={() => setInspected(null)}
          />
          <div
            aria-modal="true"
            className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${categoryBadgeClass(inspected.category)}`}
                  >
                    {inspected.category}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-600">
                    {inspected.action}
                  </span>
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                  {inspected.summary}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatExactDateTime(inspected.createdAt)}
                </p>
              </div>
              <button
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                type="button"
                onClick={() => setInspected(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase text-slate-400">
                    Actor
                  </p>
                  <p className="font-semibold text-slate-900">
                    {actorLabel(inspected)}
                  </p>
                  {inspected.actorEmail ? (
                    <p className="text-xs text-slate-600">
                      {inspected.actorEmail}
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-xs text-slate-500">
                    Type: {inspected.actorType}
                    {inspected.actorRoles?.length
                      ? ` · Roles: ${inspected.actorRoles.join(", ")}`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase text-slate-400">
                    Target
                  </p>
                  <p className="font-semibold text-slate-900">
                    {inspected.targetLabel || "—"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {inspected.targetType || "—"}
                    {inspected.targetId ? ` · ${inspected.targetId}` : ""}
                  </p>
                  {enrollmentIdFromAudit(inspected) && (
                    <button
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                      type="button"
                      onClick={() => {
                        const enrId = enrollmentIdFromAudit(inspected);

                        setInspected(null);
                        if (enrId) setDrawerEnrollmentId(enrId);
                      }}
                    >
                      Open student record
                      <ExternalLink size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 text-xs">
                <div>
                  <p className="flex items-center gap-1 font-bold uppercase text-slate-400">
                    <Globe size={12} /> Country
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-800">
                    {inspected.country || "—"}
                    {inspected.countryCode ? (
                      <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        {inspected.countryCode}
                      </span>
                    ) : null}
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1 font-bold uppercase text-slate-400">
                    <MapPin size={12} /> City
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-800">
                    {inspected.city || "—"}
                  </p>
                </div>
                <div>
                  <p className="font-bold uppercase text-slate-400">
                    IP address
                  </p>
                  <p className="mt-0.5 font-mono text-slate-700">
                    {inspected.ipAddress || "—"}
                  </p>
                </div>
                <div>
                  <p className="font-bold uppercase text-slate-400">Origin</p>
                  <p className="mt-0.5 break-all text-slate-700">
                    {inspected.origin || "—"}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="font-bold uppercase text-slate-400">
                    User-Agent
                  </p>
                  <p className="mt-0.5 break-all text-slate-600">
                    {inspected.userAgent || "—"}
                  </p>
                </div>
              </div>

              {inspected.changes && inspected.changes.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Field changes
                  </h3>
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 font-bold uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Field</th>
                          <th className="px-3 py-2">Before</th>
                          <th className="px-3 py-2">After</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {inspected.changes.map((c, idx) => (
                          <tr key={`${c.field}-${idx}`}>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                              {c.field}
                            </td>
                            <td className="px-3 py-2 text-slate-500">
                              {formatValue(c.before)}
                            </td>
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {formatValue(c.after)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {inspected.metadata &&
                Object.keys(inspected.metadata).length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                      Metadata
                    </h3>
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <tbody className="divide-y divide-slate-100">
                          {Object.entries(inspected.metadata).map(([k, v]) => (
                            <tr key={k}>
                              <td className="w-44 bg-slate-50 px-3 py-2 font-mono font-semibold text-slate-600">
                                {k}
                              </td>
                              <td className="break-all px-3 py-2 text-slate-800">
                                {formatValue(v)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {drawerEnrollmentId && (
        <EnrollmentDetailDrawer
          enrollmentId={drawerEnrollmentId}
          onClose={() => setDrawerEnrollmentId(null)}
          onStatusUpdated={() => void load()}
        />
      )}
    </div>
  );
}
