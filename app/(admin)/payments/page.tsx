"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";

import {
  ReversePaymentModal,
  type ReversiblePaymentTarget,
} from "@/components/payments/ReversePaymentModal";
import api from "@/services/api";
import { exportToCsv } from "@/lib/csv-export";
import { formatPaymentAmountCell } from "@/lib/format-money";
import {
  ADMIN_RECORD_PAYMENT_METHODS,
  formatPaymentChannelLabel,
  formatPaymentMethodLabel,
} from "@/lib/payment-labels";
import {
  downloadPaymentHistoryReportPdf,
  downloadPaymentReceiptPdf,
  formatExactDateTimeTable,
  type PaymentReceiptData,
} from "@/lib/admin-documents";

type PaymentRecord = PaymentReceiptData & {
  _id: string;
  method?: string;
  channel?: string;
  canReverify?: boolean;
  baseCurrencyCode?: string;
  originalAmount?: number;
  originalCurrencyCode?: string;
  exchangeRateToBase?: number;
  recordedByEmail?: string;
  reversedAt?: string;
  reversedByEmail?: string;
  reversalReason?: string;
};

type HistoryResponse = {
  data: PaymentRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: {
    totalRecords: number;
    totalPaidAmount: number;
    pendingCount?: number;
    reversedCount?: number;
    reversedAmount?: number;
  };
};

function statusClass(status: string) {
  if (status === "paid") return "bg-emerald-100 text-emerald-800";
  if (status === "failed") return "bg-rose-100 text-rose-800";
  if (status === "reversed") return "bg-slate-200 text-slate-700";

  return "bg-amber-100 text-amber-900";
}

function methodLabel(row: PaymentRecord) {
  return row.methodLabel || formatPaymentMethodLabel(row.method);
}

function channelLabel(row: PaymentRecord) {
  return row.channelLabel || formatPaymentChannelLabel(row.channel);
}

function toReceipt(row: PaymentRecord): PaymentReceiptData {
  return {
    reference: row.reference,
    status: row.status,
    amount: row.amount,
    methodLabel: methodLabel(row),
    channelLabel: channelLabel(row),
    notes: row.notes,
    recordedByEmail: row.recordedByEmail,
    reversedAt: row.reversedAt,
    reversedByEmail: row.reversedByEmail,
    reversalReason: row.reversalReason,
    baseCurrencyCode: row.baseCurrencyCode,
    originalAmount: row.originalAmount,
    originalCurrencyCode: row.originalCurrencyCode,
    exchangeRateToBase: row.exchangeRateToBase,
    initiatedAt: row.initiatedAt,
    payedAt: row.payedAt,
    createdAt: row.createdAt,
    payer: row.payer,
  };
}

export default function PaymentHistoryPage() {
  const [rows, setRows] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [channel, setChannel] = useState("");
  const [currency, setCurrency] = useState("");
  const [currencies, setCurrencies] = useState<
    { code: string; name: string }[]
  >([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
    limit: 50,
  });
  const [summary, setSummary] = useState<{
    totalRecords: number;
    totalPaidAmount: number;
    pendingCount?: number;
    reversedCount?: number;
    reversedAmount?: number;
  }>({ totalRecords: 0, totalPaidAmount: 0 });
  const [reverifyingId, setReverifyingId] = useState<string | null>(null);
  const [reverseTarget, setReverseTarget] =
    useState<ReversiblePaymentTarget | null>(null);
  const [banner, setBanner] = useState<{
    tone: "success" | "info" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await api.get<{ data: { code: string; name: string }[] }>(
          "/payments/currencies",
        );

        setCurrencies(res.data?.data ?? []);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const buildFilterParams = useCallback(() => {
    return {
      q: search.trim() || undefined,
      status: status || undefined,
      method: method || undefined,
      channel: channel || undefined,
      currency: currency || undefined,
      from: from || undefined,
      to: to || undefined,
    };
  }, [search, status, method, channel, currency, from, to]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<HistoryResponse>("/payments/admin/history", {
        params: {
          ...buildFilterParams(),
          page,
          limit: 50,
        },
      });

      setRows(res.data.data ?? []);
      setPagination(res.data.pagination);
      setSummary(res.data.summary);
    } catch (e) {
      console.error(e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) setPage(1);
    else void load();
  };

  const resetFilters = () => {
    setSearch("");
    setStatus("");
    setMethod("");
    setChannel("");
    setCurrency("");
    setFrom("");
    setTo("");
    setPage(1);
  };

  const filterNote = [
    search.trim() ? `Search: “${search.trim()}”` : null,
    status ? `Status: ${status}` : null,
    method ? `Method: ${formatPaymentMethodLabel(method)}` : null,
    channel ? `Source: ${formatPaymentChannelLabel(channel)}` : null,
    currency ? `Currency: ${currency}` : null,
    from || to ? `Dates: ${from || "…"} – ${to || "…"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const fetchAllFiltered = async () => {
    const res = await api.get<HistoryResponse>("/payments/admin/history", {
      params: {
        ...buildFilterParams(),
        exportAll: "true",
        limit: 2000,
      },
    });

    return res.data;
  };

  const handleDownloadReportPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await fetchAllFiltered();
      const allReceipts = (res.data ?? []).map(toReceipt);

      await downloadPaymentHistoryReportPdf(
        allReceipts,
        res.summary,
        filterNote || "All matching records",
      );
    } catch {
      setBanner({
        tone: "error",
        text: "Could not export payment history PDF.",
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const res = await fetchAllFiltered();

      exportToCsv(
        `Payment_history_${new Date().toISOString().slice(0, 10)}.csv`,
        [
          "Reference",
          "Status",
          "Payer Name",
          "National ID",
          "Email",
          "Phone",
          "Method",
          "Channel",
          "Base Amount",
          "Base Currency",
          "Original Amount",
          "Original Currency",
          "FX Rate",
          "Paid At",
          "Initiated At",
          "Recorded By",
          "Reversed At",
          "Reversed By",
          "Reversal Reason",
          "Notes",
        ],
        (res.data ?? []).map((r) => [
          r.reference,
          r.status,
          r.payer.name,
          r.payer.nationalId ?? "",
          r.payer.email ?? "",
          r.payer.phone ?? "",
          methodLabel(r),
          channelLabel(r),
          r.amount.toFixed(2),
          r.baseCurrencyCode ?? "USD",
          r.originalAmount != null ? r.originalAmount.toFixed(2) : "",
          r.originalCurrencyCode ?? "",
          r.exchangeRateToBase ?? "",
          r.payedAt ? new Date(r.payedAt).toISOString() : "",
          r.initiatedAt || r.createdAt
            ? new Date((r.initiatedAt || r.createdAt)!).toISOString()
            : "",
          r.recordedByEmail ?? "",
          r.reversedAt ? new Date(r.reversedAt).toISOString() : "",
          r.reversedByEmail ?? "",
          r.reversalReason ?? "",
          r.notes ?? "",
        ]),
      );
    } catch {
      setBanner({
        tone: "error",
        text: "Could not export payment history CSV.",
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const handleReverify = async (row: PaymentRecord) => {
    setReverifyingId(row._id);
    setBanner(null);
    try {
      const res = await api.post<{
        newStatus: string;
        paynowStatus?: string;
        balanceCredited?: boolean;
        message?: string;
      }>(`/payments/admin/${row._id}/reverify`);

      const { newStatus, paynowStatus, balanceCredited, message } = res.data;

      if (newStatus === "paid") {
        setBanner({
          tone: "success",
          text: `${row.reference}: Paynow status "${paynowStatus ?? "paid"}" — payment confirmed${balanceCredited ? " and student balance credited" : ""}.`,
        });
      } else if (newStatus === "failed") {
        setBanner({
          tone: "info",
          text: `${row.reference}: Paynow reported "${paynowStatus ?? "failed"}" — marked as failed.`,
        });
      } else {
        setBanner({
          tone: "info",
          text:
            message ||
            `${row.reference}: Paynow reports "${paynowStatus ?? "pending"}" — still awaiting payment.`,
        });
      }
      await load();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      setBanner({
        tone: "error",
        text:
          axiosErr.response?.data?.error ||
          `Could not re-verify ${row.reference} with Paynow.`,
      });
    } finally {
      setReverifyingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Finance
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-3xl font-black text-slate-900">
            <Receipt className="text-primary" size={32} />
            Payment history
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            All Paynow and registrar-recorded transactions. Re-verify pending
            Paynow payments, reverse erroneous entries with an audit trail, and
            export full reports.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap gap-3 rounded-2xl border border-zinc-200 bg-white px-5 py-4 shadow-sm">
            <div>
              <p className="text-xs font-bold uppercase text-zinc-400">
                Records
              </p>
              <p className="text-lg font-bold text-slate-800">
                {summary.totalRecords}
              </p>
            </div>
            <div className="border-l border-zinc-200 pl-3">
              <p className="text-xs font-bold uppercase text-zinc-400">
                Paid (filtered)
              </p>
              <p className="text-lg font-bold text-emerald-700">
                USD {summary.totalPaidAmount.toFixed(2)}
              </p>
            </div>
            {(summary.pendingCount ?? 0) > 0 && (
              <div className="border-l border-zinc-200 pl-3">
                <p className="text-xs font-bold uppercase text-amber-500">
                  Pending
                </p>
                <p className="text-lg font-bold text-amber-700">
                  {summary.pendingCount}
                </p>
              </div>
            )}
            {(summary.reversedCount ?? 0) > 0 && (
              <div className="border-l border-zinc-200 pl-3">
                <p className="text-xs font-bold uppercase text-zinc-400">
                  Reversed
                </p>
                <p className="text-lg font-bold text-slate-600">
                  {summary.reversedCount} (USD{" "}
                  {(summary.reversedAmount ?? 0).toFixed(2)})
                </p>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-bold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              disabled={loading || summary.totalRecords === 0 || exportingCsv}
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
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
              disabled={loading || summary.totalRecords === 0 || exportingPdf}
              type="button"
              onClick={() => void handleDownloadReportPdf()}
            >
              {exportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download size={16} />
              )}
              Download PDF
            </button>
          </div>
        </div>
      </header>

      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            banner.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : banner.tone === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-sky-200 bg-sky-50 text-sky-900"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="shrink-0" size={16} />
            {banner.text}
          </span>
          <button
            aria-label="Dismiss notification"
            className="rounded-md p-1 hover:bg-black/5"
            type="button"
            onClick={() => setBanner(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}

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
              placeholder="Name, ID, email, reference, phone, notes…"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">Status</label>
            <select
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="reversed">Reversed</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">Method</label>
            <select
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="">All</option>
              {ADMIN_RECORD_PAYMENT_METHODS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">Source</label>
            <select
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
            >
              <option value="">All</option>
              <option value="admin">Registrar (manual)</option>
              <option value="registration">Registration portal</option>
              <option value="student">Student portal</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-zinc-500">Currency</label>
            <select
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              <option value="">All</option>
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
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
          No payments match your filters.
        </p>
      ) : (
        <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[78rem] text-left text-sm">
              <thead className="bg-zinc-50 text-xs font-bold uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">When (exact)</th>
                  <th className="px-4 py-3">Payer</th>
                  <th className="px-4 py-3">National ID</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="sticky right-0 z-10 min-w-[11rem] bg-zinc-50 px-4 py-3 pr-5 shadow-[-6px_0_12px_-8px_rgba(0,0,0,0.15)]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map((row) => {
                  const receipt = toReceipt(row);
                  const when = formatExactDateTimeTable(
                    row.payedAt || row.initiatedAt || row.createdAt,
                  );

                  return (
                    <tr key={row._id} className="align-top hover:bg-zinc-50/80">
                      <td className="whitespace-nowrap px-4 py-3 text-xs leading-snug text-zinc-700">
                        <span className="block font-medium">{when.date}</span>
                        {when.time ? (
                          <span className="block text-zinc-500">
                            {when.time}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {row.payer.name}
                        </p>
                        {(row.payer.email || row.payer.phone) && (
                          <p className="text-xs text-zinc-500">
                            {[row.payer.email, row.payer.phone]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-700">
                        {row.payer.nationalId || "—"}
                      </td>
                      <td className="px-4 py-3 text-zinc-700">
                        <span className="block">{methodLabel(row)}</span>
                        {row.notes ? (
                          <span
                            className="mt-0.5 block max-w-[12rem] truncate text-xs text-zinc-400"
                            title={row.notes}
                          >
                            {row.notes}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-zinc-600">
                        <span className="block">{channelLabel(row)}</span>
                        {row.recordedByEmail ? (
                          <span className="mt-0.5 block text-xs text-zinc-400">
                            by {row.recordedByEmail}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-900">
                        {(() => {
                          const cell = formatPaymentAmountCell(row);

                          return (
                            <>
                              <span
                                className={`block ${row.status === "reversed" ? "line-through text-zinc-400" : ""}`}
                              >
                                {cell.primary}
                              </span>
                              {cell.secondary ? (
                                <span className="mt-0.5 block text-xs font-normal text-slate-500">
                                  {cell.secondary}
                                </span>
                              ) : null}
                            </>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${statusClass(row.status)}`}
                        >
                          {row.status}
                        </span>
                        {row.status === "reversed" && row.reversalReason ? (
                          <span
                            className="mt-1 block max-w-[12rem] text-xs text-zinc-500"
                            title={row.reversalReason}
                          >
                            {row.reversedByEmail
                              ? `${row.reversedByEmail}: `
                              : ""}
                            {row.reversalReason}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-600">
                        {row.reference}
                      </td>
                      <td className="sticky right-0 z-10 bg-white px-4 py-3 pr-5 shadow-[-6px_0_12px_-8px_rgba(0,0,0,0.12)]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/5"
                            type="button"
                            onClick={() =>
                              void downloadPaymentReceiptPdf(receipt)
                            }
                          >
                            <FileText className="shrink-0" size={13} />
                            PDF
                          </button>
                          {row.status === "pending" && row.canReverify && (
                            <button
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                              disabled={reverifyingId === row._id}
                              title="Poll Paynow for live transaction status"
                              type="button"
                              onClick={() => void handleReverify(row)}
                            >
                              {reverifyingId === row._id ? (
                                <Loader2 className="animate-spin" size={13} />
                              ) : (
                                <RefreshCw size={13} />
                              )}
                              Re-verify
                            </button>
                          )}
                          {row.status === "paid" && (
                            <button
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                              title="Reverse this payment"
                              type="button"
                              onClick={() =>
                                setReverseTarget({
                                  _id: row._id,
                                  reference: row.reference,
                                  amount: row.amount,
                                  baseCurrencyCode: row.baseCurrencyCode,
                                  payerName: row.payer.name,
                                  methodLabel: methodLabel(row),
                                })
                              }
                            >
                              <RotateCcw size={13} />
                              Reverse
                            </button>
                          )}
                        </div>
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
            {pagination.total} records) — CSV &amp; PDF exports include all
            matching records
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

      <ReversePaymentModal
        payment={reverseTarget}
        onClose={() => setReverseTarget(null)}
        onReversed={() => {
          setBanner({
            tone: "info",
            text: `Payment ${reverseTarget?.reference ?? ""} reversed and student balance updated.`,
          });
          void load();
        }}
      />
    </div>
  );
}
