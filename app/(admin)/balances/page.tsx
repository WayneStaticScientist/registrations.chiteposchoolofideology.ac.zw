"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Spinner } from "@heroui/spinner";
import {
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Scale,
  Search,
} from "lucide-react";

import { EnrollmentDetailDrawer } from "@/components/enrollments/EnrollmentDetailDrawer";
import {
  downloadArrearsReportPdf,
  formatExactDateTimeTable,
} from "@/lib/admin-documents";
import { exportToCsv } from "@/lib/csv-export";
import api from "@/services/api";

type BalanceStatus =
  | "owing"
  | "unpaid"
  | "partial"
  | "settled"
  | "overpaid"
  | "all";

type EnrollmentStageFilter = "all" | "accepted" | "registered";
type SortOption = "due_desc" | "due_asc" | "name_asc" | "recent";

type BalanceRow = {
  _id: string;
  firstName: string;
  lastName: string;
  nationalId: string;
  phoneNumber: string;
  email?: string;
  status: string;
  createdAt: string;
  totalBilled: number;
  totalPaid: number;
  amountDue: number;
  overpaidAmount: number;
  balanceState: "unpaid" | "partial" | "settled" | "overpaid";
  paidPaymentsCount: number;
  pendingPaymentsCount: number;
  lastPaymentAt?: string | null;
};

type BalanceOverview = {
  totalEligible: number;
  owingCount: number;
  unpaidCount: number;
  partialCount: number;
  settledCount: number;
  overpaidCount: number;
  totalBilledSum: number;
  totalPaidSum: number;
  totalArrearsSum: number;
};

type FilteredSummary = {
  total: number;
  filteredBilled: number;
  filteredPaid: number;
  filteredDue: number;
};

type BalancesResponse = {
  data: BalanceRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  overview: BalanceOverview;
  filteredSummary: FilteredSummary;
};

const BALANCE_TABS: { id: BalanceStatus; label: string }[] = [
  { id: "owing", label: "Owing" },
  { id: "unpaid", label: "Unpaid" },
  { id: "partial", label: "Partial" },
  { id: "settled", label: "Settled" },
  { id: "overpaid", label: "Overpaid" },
  { id: "all", label: "All" },
];

function formatUsd(amount: number) {
  return `USD ${(amount || 0).toFixed(2)}`;
}

function balanceBadgeClass(state: BalanceRow["balanceState"]) {
  switch (state) {
    case "unpaid":
      return "bg-rose-100 text-rose-800";
    case "partial":
      return "bg-amber-100 text-amber-800";
    case "overpaid":
      return "bg-sky-100 text-sky-800";
    case "settled":
    default:
      return "bg-emerald-100 text-emerald-800";
  }
}

export default function BalancesPage() {
  const [rows, setRows] = useState<BalanceRow[]>([]);
  const [overview, setOverview] = useState<BalanceOverview>({
    totalEligible: 0,
    owingCount: 0,
    unpaidCount: 0,
    partialCount: 0,
    settledCount: 0,
    overpaidCount: 0,
    totalBilledSum: 0,
    totalPaidSum: 0,
    totalArrearsSum: 0,
  });
  const [filteredSummary, setFilteredSummary] = useState<FilteredSummary>({
    total: 0,
    filteredBilled: 0,
    filteredPaid: 0,
    filteredDue: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [balanceStatus, setBalanceStatus] = useState<BalanceStatus>("owing");
  const [enrollmentStatus, setEnrollmentStatus] =
    useState<EnrollmentStageFilter>("all");
  const [sort, setSort] = useState<SortOption>("due_desc");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fetchBalances = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<BalancesResponse>(
        "/enrollments/admin/balances",
        {
          params: {
            balanceStatus,
            enrollmentStatus,
            sort,
            q: search.trim() || undefined,
            page,
            limit: 25,
          },
        },
      );

      setRows(res.data.data ?? []);
      setPagination(res.data.pagination);
      setOverview(res.data.overview);
      setFilteredSummary(res.data.filteredSummary);
    } catch (err) {
      console.error("Failed to fetch balances", err);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [balanceStatus, enrollmentStatus, sort, search, page]);

  useEffect(() => {
    void fetchBalances();
  }, [fetchBalances]);

  const applySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  };

  const selectBalanceTab = (next: BalanceStatus) => {
    setBalanceStatus(next);
    setPage(1);
  };

  const fetchAllForExport = async () => {
    const res = await api.get<BalancesResponse>("/enrollments/admin/balances", {
      params: {
        balanceStatus,
        enrollmentStatus,
        sort,
        q: search.trim() || undefined,
        exportAll: "true",
        limit: 2000,
      },
    });

    return res.data;
  };

  const filterNote = [
    `Balance: ${balanceStatus}`,
    enrollmentStatus !== "all" ? `Stage: ${enrollmentStatus}` : null,
    search.trim() ? `Search: "${search.trim()}"` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const res = await fetchAllForExport();

      exportToCsv(
        `Balances_arrears_${new Date().toISOString().slice(0, 10)}.csv`,
        [
          "First Name",
          "Last Name",
          "National ID",
          "Phone",
          "Email",
          "Stage",
          "Billed (USD)",
          "Paid (USD)",
          "Balance Due (USD)",
          "Overpaid (USD)",
          "Balance Status",
          "Paid Payments",
          "Pending Paynow",
          "Last Payment",
        ],
        (res.data ?? []).map((r) => [
          r.firstName,
          r.lastName,
          r.nationalId,
          r.phoneNumber,
          r.email ?? "",
          r.status,
          r.totalBilled.toFixed(2),
          r.totalPaid.toFixed(2),
          r.amountDue.toFixed(2),
          r.overpaidAmount.toFixed(2),
          r.balanceState,
          r.paidPaymentsCount,
          r.pendingPaymentsCount,
          r.lastPaymentAt ? new Date(r.lastPaymentAt).toISOString() : "",
        ]),
      );
    } catch {
      alert("Could not export balances CSV.");
    } finally {
      setExportingCsv(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await fetchAllForExport();

      await downloadArrearsReportPdf(
        (res.data ?? []).map((r) => ({
          name: `${r.firstName} ${r.lastName}`.trim(),
          nationalId: r.nationalId,
          enrollmentStatus: r.status,
          totalBilled: r.totalBilled,
          totalPaid: r.totalPaid,
          amountDue: r.amountDue,
          balanceState: r.balanceState,
          lastPaymentAt: r.lastPaymentAt,
        })),
        res.filteredSummary,
        filterNote,
      );
    } catch {
      alert("Could not generate balances PDF.");
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Finance
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-3xl font-black text-slate-900">
            <Scale className="text-primary" size={30} />
            Balances &amp; arrears
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Track unpaid and partially settled accepted or registered student
            accounts, pending Paynow checks, and downloadable fee statements.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-bold text-zinc-700 shadow-sm hover:bg-zinc-50 disabled:opacity-50"
            disabled={loading || filteredSummary.total === 0 || exportingCsv}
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
            disabled={loading || filteredSummary.total === 0 || exportingPdf}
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
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-700">
            Total arrears due
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {formatUsd(overview.totalArrearsSum)}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {overview.owingCount} student{overview.owingCount === 1 ? "" : "s"}{" "}
            owing · {overview.totalEligible} total billed
          </p>
        </div>

        <button
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${
            balanceStatus === "unpaid"
              ? "border-rose-400 bg-rose-50 ring-2 ring-rose-200"
              : "border-zinc-200 bg-white hover:border-rose-200"
          }`}
          type="button"
          onClick={() => selectBalanceTab("unpaid")}
        >
          <p className="text-xs font-bold uppercase tracking-wide text-rose-600">
            Unpaid accounts
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {overview.unpaidCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Zero payments recorded</p>
        </button>

        <button
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${
            balanceStatus === "partial"
              ? "border-amber-400 bg-amber-50 ring-2 ring-amber-200"
              : "border-zinc-200 bg-white hover:border-amber-200"
          }`}
          type="button"
          onClick={() => selectBalanceTab("partial")}
        >
          <p className="text-xs font-bold uppercase tracking-wide text-amber-600">
            Partially paid
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {overview.partialCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Installments remaining</p>
        </button>

        <button
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${
            balanceStatus === "settled"
              ? "border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200"
              : "border-zinc-200 bg-white hover:border-emerald-200"
          }`}
          type="button"
          onClick={() => selectBalanceTab("settled")}
        >
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
            Settled accounts
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {overview.settledCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.overpaidCount > 0
              ? `Includes ${overview.overpaidCount} overpaid`
              : "Paid in full"}
          </p>
        </button>
      </section>

      <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {BALANCE_TABS.map((tab) => (
            <button
              key={tab.id}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                balanceStatus === tab.id
                  ? "bg-primary text-white shadow-sm"
                  : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
              }`}
              type="button"
              onClick={() => selectBalanceTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form className="flex flex-wrap items-end gap-3" onSubmit={applySearch}>
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
              size={18}
            />
            <input
              className="w-full rounded-xl border border-zinc-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
              placeholder="Search student name, National ID, email, or phone…"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-bold text-zinc-500">Stage</label>
            <select
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={enrollmentStatus}
              onChange={(e) => {
                setEnrollmentStatus(e.target.value as EnrollmentStageFilter);
                setPage(1);
              }}
            >
              <option value="all">Accepted &amp; Registered</option>
              <option value="accepted">Accepted only</option>
              <option value="registered">Registered only</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-zinc-500">Sort</label>
            <select
              className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortOption);
                setPage(1);
              }}
            >
              <option value="due_desc">Highest due</option>
              <option value="due_asc">Lowest due</option>
              <option value="name_asc">Name A–Z</option>
              <option value="recent">Newest first</option>
            </select>
          </div>

          <button
            className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-zinc-800"
            type="submit"
          >
            Apply
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-500">
          <p>
            Showing{" "}
            <strong className="text-zinc-800">{filteredSummary.total}</strong>{" "}
            matching account{filteredSummary.total === 1 ? "" : "s"}
          </p>
          <p>
            Filtered billed:{" "}
            <strong className="text-zinc-800">
              {formatUsd(filteredSummary.filteredBilled)}
            </strong>{" "}
            · Paid:{" "}
            <strong className="text-emerald-700">
              {formatUsd(filteredSummary.filteredPaid)}
            </strong>{" "}
            · Due:{" "}
            <strong className="text-amber-700">
              {formatUsd(filteredSummary.filteredDue)}
            </strong>
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Spinner color="success" size="lg" />
          </div>
        ) : rows.length === 0 ? (
          <p className="px-6 py-16 text-center text-zinc-500">
            No student accounts match this balance filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-4">Student</th>
                  <th className="px-5 py-4">National ID</th>
                  <th className="px-5 py-4">Stage</th>
                  <th className="px-5 py-4">Billed / Paid / Due</th>
                  <th className="px-5 py-4">Last payment</th>
                  <th className="px-5 py-4 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map((row) => {
                  const pct =
                    row.totalBilled > 0
                      ? Math.min(
                          100,
                          Math.round((row.totalPaid / row.totalBilled) * 100),
                        )
                      : 100;
                  const lastPay = formatExactDateTimeTable(row.lastPaymentAt);

                  return (
                    <tr
                      key={row._id}
                      className="cursor-pointer transition-colors hover:bg-zinc-50/80"
                      onClick={() => setSelectedId(row._id)}
                    >
                      <td className="px-5 py-4">
                        <div className="font-bold text-zinc-900">
                          {row.firstName} {row.lastName}
                        </div>
                        <div className="text-xs text-zinc-500">
                          {row.phoneNumber}
                        </div>
                        {row.email ? (
                          <div className="text-xs text-zinc-500">
                            {row.email}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs font-semibold text-zinc-700">
                        {row.nationalId}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold uppercase text-emerald-800">
                          {row.status}
                        </span>
                      </td>
                      <td className="min-w-[14rem] px-5 py-4">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-zinc-800">
                            ${row.totalBilled.toFixed(2)} billed · $
                            {row.totalPaid.toFixed(2)} paid
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${balanceBadgeClass(row.balanceState)}`}
                          >
                            {row.balanceState}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                          <div
                            className={`h-full rounded-full ${
                              row.amountDue <= 0
                                ? "bg-emerald-500"
                                : "bg-amber-500"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`font-bold ${
                              row.amountDue > 0
                                ? "text-amber-700"
                                : "text-emerald-700"
                            }`}
                          >
                            {row.amountDue > 0
                              ? `Due $${row.amountDue.toFixed(2)}`
                              : row.overpaidAmount > 0
                                ? `Credit $${row.overpaidAmount.toFixed(2)}`
                                : "Settled"}
                          </span>
                          {row.pendingPaymentsCount > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              {row.pendingPaymentsCount} pending Paynow
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-zinc-600">
                        {row.lastPaymentAt ? (
                          <>
                            <span className="block font-medium">
                              {lastPay.date}
                            </span>
                            {lastPay.time ? (
                              <span className="block text-zinc-400">
                                {lastPay.time}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-zinc-400">No paid records</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right text-primary">
                        <ChevronRight className="ml-auto" size={20} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-zinc-500">
            Page {pagination.page} of {pagination.totalPages} (
            {pagination.total} records)
          </p>
          <div className="flex gap-2">
            <button
              className="rounded-lg border border-zinc-200 px-3 py-1.5 disabled:opacity-40"
              disabled={page <= 1 || loading}
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              className="rounded-lg border border-zinc-200 px-3 py-1.5 disabled:opacity-40"
              disabled={page >= pagination.totalPages || loading}
              type="button"
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {selectedId && (
        <EnrollmentDetailDrawer
          enrollmentId={selectedId}
          onClose={() => setSelectedId(null)}
          onStatusUpdated={() => void fetchBalances()}
        />
      )}
    </div>
  );
}
