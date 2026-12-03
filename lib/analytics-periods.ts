export type AnalyticsGroupBy = "day" | "month" | "year";

export type AnalyticsPoint = {
  period: string;
  count: number;
  amount: number;
};

export function toDateInputValue(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}

export function toMonthInputValue(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");

  return `${y}-${m}`;
}

export function rangeForMonth(monthValue: string): {
  start: Date;
  end: Date;
  daysInMonth: number;
} {
  const [yRaw, mRaw] = monthValue.split("-");
  const now = new Date();
  const year = Number(yRaw) || now.getFullYear();
  const monthIndex = (Number(mRaw) || now.getMonth() + 1) - 1;
  const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const end = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);

  return { start, end, daysInMonth: end.getDate() };
}

export function rangeForYear(year: number): { start: Date; end: Date } {
  const start = new Date(year, 0, 1, 0, 0, 0, 0);
  const end = new Date(year, 11, 31, 23, 59, 59, 999);

  return { start, end };
}

export function rangeForYearSpan(
  fromYear: number,
  toYear: number,
): { start: Date; end: Date } {
  const minY = Math.min(fromYear, toYear);
  const maxY = Math.max(fromYear, toYear);

  return {
    start: new Date(minY, 0, 1, 0, 0, 0, 0),
    end: new Date(maxY, 11, 31, 23, 59, 59, 999),
  };
}

export function defaultRangeForGroupBy(groupBy: AnalyticsGroupBy): {
  start: Date;
  end: Date;
} {
  const now = new Date();

  if (groupBy === "day") {
    return rangeForMonth(toMonthInputValue(now));
  }
  if (groupBy === "month") {
    return rangeForYear(now.getFullYear());
  }

  return rangeForYearSpan(now.getFullYear() - 4, now.getFullYear());
}

function addPeriod(date: Date, groupBy: AnalyticsGroupBy) {
  const next = new Date(date);

  if (groupBy === "day") {
    next.setDate(next.getDate() + 1);
  } else if (groupBy === "month") {
    next.setMonth(next.getMonth() + 1);
  } else {
    next.setFullYear(next.getFullYear() + 1);
  }

  return next;
}

function formatPeriod(date: Date, groupBy: AnalyticsGroupBy) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  if (groupBy === "day") return `${y}-${m}-${d}`;
  if (groupBy === "month") return `${y}-${m}`;

  return String(y);
}

export function fillAnalyticsSeries(
  points: AnalyticsPoint[],
  start: Date,
  end: Date,
  groupBy: AnalyticsGroupBy,
): AnalyticsPoint[] {
  const map = new Map(points.map((p) => [p.period, p]));
  const result: AnalyticsPoint[] = [];
  let cursor = new Date(start);

  cursor.setHours(0, 0, 0, 0);

  const endTime = end.getTime();

  while (cursor.getTime() <= endTime) {
    const period = formatPeriod(cursor, groupBy);
    const hit = map.get(period);

    result.push({
      period,
      count: hit?.count ?? 0,
      amount: hit?.amount ?? 0,
    });
    cursor = addPeriod(cursor, groupBy);
  }

  return result;
}

export function formatPeriodLabel(period: string, groupBy: AnalyticsGroupBy) {
  if (groupBy === "year") return period;
  if (groupBy === "month") {
    const [y, m] = period.split("-");
    const date = new Date(Number(y), Number(m) - 1, 1);

    return date.toLocaleDateString("en-US", { month: "short" });
  }
  const dayNum = Number(period.split("-")[2]);

  return Number.isFinite(dayNum) ? String(dayNum) : period;
}

export function formatPeriodTooltipTitle(
  period: string,
  groupBy: AnalyticsGroupBy,
) {
  if (!period) return "";
  if (groupBy === "year") return `Year ${period}`;
  if (groupBy === "month") {
    const [y, m] = period.split("-");
    const date = new Date(Number(y), Number(m) - 1, 1);

    return date.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  }
  const date = new Date(`${period}T12:00:00`);

  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function dailyXAxisTicks(daysInMonth: number): string[] {
  const base = ["1", "5", "10", "15", "20", "25"];
  const last = String(daysInMonth);

  if (!base.includes(last)) {
    base.push(last);
  }

  return base;
}
