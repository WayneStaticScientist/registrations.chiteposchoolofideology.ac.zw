"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  AnalyticsGroupBy,
  AnalyticsPoint,
  dailyXAxisTicks,
  fillAnalyticsSeries,
  formatPeriodLabel,
  formatPeriodTooltipTitle,
  rangeForMonth,
  rangeForYear,
  rangeForYearSpan,
  toDateInputValue,
  toMonthInputValue,
} from "@/lib/analytics-periods";
import api from "@/services/api";

type AnalyticsResponse = {
  groupBy: AnalyticsGroupBy;
  startDate: string;
  endDate: string;
  payments: AnalyticsPoint[];
  enrollments: AnalyticsPoint[];
  certifications: AnalyticsPoint[];
};

const MODE_TABS: { value: AnalyticsGroupBy; label: string; hint: string }[] = [
  { value: "day", label: "Daily", hint: "Days 1–28/30/31 of a month" },
  { value: "month", label: "Monthly", hint: "Jan–Dec of a year" },
  { value: "year", label: "Yearly", hint: "Totals by year" },
];

function formatMoney(amount: number) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function shiftMonth(monthValue: string, delta: number): string {
  const [yRaw, mRaw] = monthValue.split("-");
  const now = new Date();
  const date = new Date(
    Number(yRaw) || now.getFullYear(),
    (Number(mRaw) || now.getMonth() + 1) - 1 + delta,
    1,
  );

  return toMonthInputValue(date);
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
      <h3 className="text-base font-bold text-slate-800">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      <div className="mt-4 h-64 w-full min-w-0">{children}</div>
    </div>
  );
}

export function AdminAnalyticsCharts({
  compact = false,
}: {
  compact?: boolean;
}) {
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();

  const [groupBy, setGroupBy] = useState<AnalyticsGroupBy>("day");
  const [selectedMonth, setSelectedMonth] = useState(() =>
    toMonthInputValue(now),
  );
  const [selectedYear, setSelectedYear] = useState(() => currentYear);
  const [fromYear, setFromYear] = useState(() => currentYear - 4);
  const [toYear, setToYear] = useState(() => currentYear);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [raw, setRaw] = useState<AnalyticsResponse | null>(null);

  const yearOptions = useMemo(() => {
    const list: number[] = [];

    for (let y = currentYear + 1; y >= currentYear - 10; y--) {
      list.push(y);
    }

    return list;
  }, [currentYear]);

  const { start, end, daysInMonth } = useMemo(() => {
    if (groupBy === "day") {
      return rangeForMonth(selectedMonth);
    }
    if (groupBy === "month") {
      return { ...rangeForYear(selectedYear), daysInMonth: 31 };
    }

    return { ...rangeForYearSpan(fromYear, toYear), daysInMonth: 31 };
  }, [groupBy, selectedMonth, selectedYear, fromYear, toYear]);

  const startDate = useMemo(() => toDateInputValue(start), [start]);
  const endDate = useMemo(() => toDateInputValue(end), [end]);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const timezone =
        typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone
          : undefined;
      const res = await api.get<{ data: AnalyticsResponse }>(
        "/users/admin/dashboard/analytics",
        {
          params: { groupBy, startDate, endDate, timezone },
        },
      );

      setRaw(res.data.data);
    } catch {
      setError("Could not load chart data.");
      setRaw(null);
    } finally {
      setLoading(false);
    }
  }, [groupBy, startDate, endDate]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchAnalytics();
    }, 200);

    return () => window.clearTimeout(timer);
  }, [fetchAnalytics]);

  const chartData = useMemo(() => {
    if (!raw) return [];
    const payments = fillAnalyticsSeries(raw.payments, start, end, groupBy);
    const enrollments = fillAnalyticsSeries(
      raw.enrollments,
      start,
      end,
      groupBy,
    );
    const certifications = fillAnalyticsSeries(
      raw.certifications,
      start,
      end,
      groupBy,
    );

    return payments.map((p, i) => ({
      period: p.period,
      label: formatPeriodLabel(p.period, groupBy),
      payments: p.amount,
      paymentCount: p.count,
      enrollments: enrollments[i]?.count ?? 0,
      certifications: certifications[i]?.count ?? 0,
    }));
  }, [raw, start, end, groupBy]);

  const totals = useMemo(() => {
    return chartData.reduce(
      (acc, row) => ({
        payments: acc.payments + row.payments,
        enrollments: acc.enrollments + row.enrollments,
        certifications: acc.certifications + row.certifications,
      }),
      { payments: 0, enrollments: 0, certifications: 0 },
    );
  }, [chartData]);

  const periodCaption = useMemo(() => {
    if (groupBy === "day") {
      const monthLabel = start.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });

      return `${monthLabel} (Days 1–${daysInMonth})`;
    }
    if (groupBy === "month") {
      return `Year ${selectedYear} (Jan–Dec)`;
    }

    return `${Math.min(fromYear, toYear)}–${Math.max(fromYear, toYear)}`;
  }, [groupBy, start, daysInMonth, selectedYear, fromYear, toYear]);

  const xAxisProps = useMemo(() => {
    if (groupBy === "day") {
      return {
        dataKey: "label",
        ticks: dailyXAxisTicks(daysInMonth),
        tick: { fontSize: 11 },
      };
    }
    if (groupBy === "month") {
      return {
        dataKey: "label",
        interval: "preserveStartEnd" as const,
        minTickGap: 10,
        tick: { fontSize: 11 },
      };
    }

    return {
      dataKey: "label",
      interval: 0,
      tick: { fontSize: 11 },
    };
  }, [groupBy, daysInMonth]);

  return (
    <section className="space-y-6" id="analytics">
      {!compact && (
        <div className="border-b border-slate-200 pb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Insights
          </p>
          <h2 className="mt-2 text-xl font-bold text-slate-800">
            Trends &amp; collections
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Payments (paid), new enrollments, and certificates issued —{" "}
            {periodCaption}.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* 3 Filter Tabs: Daily, Monthly, Yearly */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            {MODE_TABS.map((tab) => (
              <button
                key={tab.value}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                  groupBy === tab.value
                    ? "bg-primary text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                title={tab.hint}
                type="button"
                onClick={() => setGroupBy(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Mode-specific Custom Picker */}
          {groupBy === "day" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Month:
              </span>
              <button
                aria-label="Previous month"
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
              >
                <ChevronLeft size={16} />
              </button>
              <input
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/15"
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
              />
              <button
                aria-label="Next month"
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
              >
                <ChevronRight size={16} />
              </button>
              {selectedMonth !== toMonthInputValue(now) && (
                <button
                  className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/5"
                  type="button"
                  onClick={() => setSelectedMonth(toMonthInputValue(now))}
                >
                  This month
                </button>
              )}
            </div>
          )}

          {groupBy === "month" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Year:
              </span>
              <button
                aria-label="Previous year"
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
                type="button"
                onClick={() => setSelectedYear((y) => y - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <select
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/15"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <button
                aria-label="Next year"
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
                type="button"
                onClick={() => setSelectedYear((y) => y + 1)}
              >
                <ChevronRight size={16} />
              </button>
              {selectedYear !== currentYear && (
                <button
                  className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/5"
                  type="button"
                  onClick={() => setSelectedYear(currentYear)}
                >
                  This year
                </button>
              )}
            </div>
          )}

          {groupBy === "year" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Years:
              </span>
              <select
                aria-label="From year"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-primary focus:bg-white focus:outline-none"
                value={fromYear}
                onChange={(e) => setFromYear(Number(e.target.value))}
              >
                {yearOptions.map((y) => (
                  <option key={`from-${y}`} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-400">to</span>
              <select
                aria-label="To year"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-primary focus:bg-white focus:outline-none"
                value={toYear}
                onChange={(e) => setToYear(Number(e.target.value))}
              >
                {yearOptions.map((y) => (
                  <option key={`to-${y}`} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-primary/5 px-4 py-3 ring-1 ring-primary/15">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Collected ({periodCaption})
            </p>
            <p className="mt-1 text-lg font-bold text-slate-800">
              {formatMoney(totals.payments)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/80">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Enrollments
            </p>
            <p className="mt-1 text-lg font-bold text-slate-800">
              {totals.enrollments}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/80">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Certificates
            </p>
            <p className="mt-1 text-lg font-bold text-slate-800">
              {totals.certifications}
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-secondary/20 bg-secondary/5 p-6 text-center text-sm text-secondary">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ChartCard
            subtitle={`Paid amounts · ${periodCaption}`}
            title="Payments collected"
          >
            <ResponsiveContainer height="100%" width="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="payGradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#008A2E" stopOpacity={0.35} />
                    <stop
                      offset="100%"
                      stopColor="#008A2E"
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis {...xAxisProps} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `$${v}`}
                  width={48}
                />
                <Tooltip
                  formatter={(value) => [
                    formatMoney(
                      typeof value === "number" ? value : Number(value) || 0,
                    ),
                    "Collected",
                  ]}
                  labelFormatter={(_, payload) =>
                    formatPeriodTooltipTitle(
                      String(payload?.[0]?.payload?.period ?? ""),
                      groupBy,
                    )
                  }
                />
                <Area
                  dataKey="payments"
                  fill="url(#payGradient)"
                  stroke="#008A2E"
                  strokeWidth={2}
                  type="monotone"
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            subtitle={`Applications submitted · ${periodCaption}`}
            title="New enrollments"
          >
            <ResponsiveContainer height="100%" width="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis {...xAxisProps} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                  width={32}
                />
                <Tooltip
                  formatter={(value) => [
                    typeof value === "number" ? value : Number(value) || 0,
                    "Enrollments",
                  ]}
                  labelFormatter={(_, payload) =>
                    formatPeriodTooltipTitle(
                      String(payload?.[0]?.payload?.period ?? ""),
                      groupBy,
                    )
                  }
                />
                <Bar
                  dataKey="enrollments"
                  fill="#008A2E"
                  maxBarSize={40}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            subtitle={`Certificates issued · ${periodCaption}`}
            title="Certifications issued"
          >
            <ResponsiveContainer height="100%" width="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis {...xAxisProps} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                  width={32}
                />
                <Tooltip
                  formatter={(value) => [
                    typeof value === "number" ? value : Number(value) || 0,
                    "Certificates",
                  ]}
                  labelFormatter={(_, payload) =>
                    formatPeriodTooltipTitle(
                      String(payload?.[0]?.payload?.period ?? ""),
                      groupBy,
                    )
                  }
                />
                <Legend />
                <Bar
                  dataKey="certifications"
                  fill="#047857"
                  maxBarSize={40}
                  name="Issued"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            subtitle={`Enrollments vs certificates · ${periodCaption}`}
            title="Combined activity"
          >
            <ResponsiveContainer height="100%" width="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis {...xAxisProps} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                  width={32}
                />
                <Tooltip
                  labelFormatter={(_, payload) =>
                    formatPeriodTooltipTitle(
                      String(payload?.[0]?.payload?.period ?? ""),
                      groupBy,
                    )
                  }
                />
                <Legend />
                <Bar
                  dataKey="enrollments"
                  fill="#008A2E"
                  maxBarSize={28}
                  name="Enrollments"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="certifications"
                  fill="#64748b"
                  maxBarSize={28}
                  name="Certificates"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}
    </section>
  );
}
