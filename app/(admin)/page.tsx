"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  Clock,
  DollarSign,
  Loader2,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";

import { AdminAnalyticsCharts } from "@/components/admin/AdminAnalyticsCharts";
import { StatCard } from "@/components/admin/StatCard";
import { formatExactDateTimeTable } from "@/lib/admin-documents";
import api from "@/services/api";

interface AdminStats {
  totalRegistered: number;
  totalPending: number;
  totalAmountBilled: number;
  totalPaymentsCollected: number;
  paidTransactionCount: number;
  outstandingBalance: number;
  totalOverpaid?: number;
  owingStudentCount?: number;
  totalPaidToday?: number;
  paidCountToday?: number;
  totalPaidYesterday?: number;
  paidCountYesterday?: number;
  totalPaidLast7Days?: number;
  paidCountLast7Days?: number;
  totalPaidThisMonth?: number;
  paidCountThisMonth?: number;
  totalPaidThisYear?: number;
  paidCountThisYear?: number;
}

type RecentAuditItem = {
  _id: string;
  action: string;
  category: string;
  severity: "info" | "warning" | "critical";
  actorType: "user" | "system" | "anonymous";
  actorName?: string;
  actorEmail?: string;
  summary: string;
  createdAt: string;
};

function formatMoney(amount: number) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(amount || 0);
}

function txHint(count = 0, note?: string) {
  const base = `${count} paid payment${count === 1 ? "" : "s"}`;

  return note ? `${base} · ${note}` : base;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [recentAudit, setRecentAudit] = useState<RecentAuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [statsRes, auditRes] = await Promise.all([
          api.get("/users/admin/dashboard/stats"),
          api
            .get<{ data: RecentAuditItem[] }>("/audit/logs", {
              params: { limit: 6 },
            })
            .catch(() => ({ data: { data: [] } })),
        ]);

        if (statsRes.data?.data) {
          setStats(statsRes.data.data);
        }
        setRecentAudit(auditRes.data?.data ?? []);
      } catch (err) {
        console.error("Failed to fetch dashboard stats", err);
        setError("Could not load dashboard statistics.");
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
        {error || "Something went wrong."}
      </div>
    );
  }

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          Overview
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-800">
          Dashboard
        </h1>
        <p className="mt-2 text-slate-500">{today}</p>
        <p className="mt-1 text-sm text-slate-500">
          Enrollments and payment collections across the school.
        </p>
      </div>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Users}
          title="Registered students"
          value={stats.totalRegistered}
        />
        <StatCard
          hint="Awaiting review or payment"
          icon={Clock}
          title="Pending enrollments"
          value={stats.totalPending}
        />
        <StatCard
          hint={`${stats.paidTransactionCount} paid transaction${stats.paidTransactionCount === 1 ? "" : "s"} (Payment records)`}
          icon={DollarSign}
          title="Total collected"
          value={formatMoney(stats.totalPaymentsCollected)}
        />
        <StatCard
          hint={`Billed ${formatMoney(stats.totalAmountBilled)} · ${stats.owingStudentCount ?? 0} owing${
            (stats.totalOverpaid ?? 0) > 0
              ? ` · ${formatMoney(stats.totalOverpaid ?? 0)} overpaid credits`
              : ""
          }`}
          icon={Receipt}
          title="Outstanding balance"
          value={formatMoney(stats.outstandingBalance)}
        />
      </section>

      <section className="space-y-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Collections by period
          </p>
          <p className="mt-0.5 text-sm text-slate-500">
            Confirmed paid transactions across recent time windows.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <StatCard
            hint={txHint(stats.paidCountToday)}
            icon={DollarSign}
            title="Paid today"
            value={formatMoney(stats.totalPaidToday ?? 0)}
          />
          <StatCard
            hint={txHint(stats.paidCountYesterday)}
            icon={Clock}
            title="Paid yesterday"
            value={formatMoney(stats.totalPaidYesterday ?? 0)}
          />
          <StatCard
            hint={txHint(stats.paidCountLast7Days, "incl. today")}
            icon={TrendingUp}
            title="Last 7 days"
            value={formatMoney(stats.totalPaidLast7Days ?? 0)}
          />
          <StatCard
            hint={txHint(
              stats.paidCountThisMonth,
              new Date().toLocaleDateString(undefined, { month: "long" }),
            )}
            icon={CalendarDays}
            title="This month"
            value={formatMoney(stats.totalPaidThisMonth ?? 0)}
          />
          <StatCard
            hint={txHint(
              stats.paidCountThisYear,
              String(new Date().getFullYear()),
            )}
            icon={CalendarRange}
            title="This year"
            value={formatMoney(stats.totalPaidThisYear ?? 0)}
          />
        </div>
      </section>

      <AdminAnalyticsCharts />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <h2 className="text-lg font-bold text-slate-800">Quick actions</h2>
        <p className="mt-1 text-sm text-slate-500">
          Common registration, finance, and audit tasks.
        </p>
        <div className="mt-6 flex flex-col flex-wrap gap-3 sm:flex-row">
          <Link
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-primary/90"
            href="/enrollments"
          >
            Review enrollments
            <ArrowRight size={16} />
          </Link>
          <Link
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:border-primary/30 hover:text-primary"
            href="/balances"
          >
            Balances &amp; arrears
          </Link>
          <Link
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:border-primary/30 hover:text-primary"
            href="/fees"
          >
            Manage fee structures
          </Link>
          <Link
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:border-primary/30 hover:text-primary"
            href="/audit-logs"
          >
            Audit logs
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-primary" size={20} />
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Recent activity
              </h2>
              <p className="text-sm text-slate-500">
                Latest sign-ins, approvals, payments, and configuration changes.
              </p>
            </div>
          </div>
          <Link
            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            href="/audit-logs"
          >
            View all audit logs
            <ArrowRight size={15} />
          </Link>
        </div>

        {recentAudit.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
            No activity logged yet. Sign-ins, approvals, and financial actions
            will appear here automatically.
          </p>
        ) : (
          <ul className="mt-5 divide-y divide-slate-100">
            {recentAudit.map((item) => {
              const when = formatExactDateTimeTable(item.createdAt);
              const dotColor =
                item.severity === "critical"
                  ? "bg-rose-500"
                  : item.severity === "warning"
                    ? "bg-amber-500"
                    : "bg-emerald-500";

              return (
                <li
                  key={item._id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      aria-hidden
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColor}`}
                    />
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        {item.summary}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.actorName ||
                          item.actorEmail ||
                          (item.actorType === "system"
                            ? "System"
                            : "Anonymous")}
                        {" · "}
                        <span className="font-mono">{item.action}</span>
                      </p>
                    </div>
                  </div>
                  <span className="whitespace-nowrap pl-4.5 text-xs text-slate-400 sm:pl-0">
                    {when.date} {when.time}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
