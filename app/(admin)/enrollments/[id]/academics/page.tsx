"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  BookOpenCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Trophy,
  User,
} from "lucide-react";

import {
  AttendanceHeatmap,
  type HeatmapDay,
} from "@/components/attendance/AttendanceHeatmap";
import { formatExactDateTimeTable } from "@/lib/admin-documents";
import { exportToCsv } from "@/lib/csv-export";
import api from "@/services/api";

type CourseOption = {
  _id: string;
  code?: string;
  title: string;
};

type AttendanceRecordRow = {
  _id: string;
  date: string;
  status: string;
  watchPercent: number | null;
  courseId?: string;
  courseCode?: string;
  courseTitle: string;
  sessionTitle: string;
};

type QuizAttemptRow = {
  _id: string;
  quizId: string;
  quizTitle: string;
  courseId?: string;
  courseCode?: string;
  courseTitle: string;
  topicTitle: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  status: "in-progress" | "completed";
  startedAt: string;
  completedAt: string | null;
};

type CurriculumQuizRow = {
  _id: string;
  title: string;
  durationMinutes: number;
  questionCount: number;
  topicId?: string;
  topicTitle: string;
  courseId?: string;
  courseCode?: string;
  courseTitle: string;
};

type AcademicsResponse = {
  enrollment: {
    _id: string;
    firstName: string;
    lastName: string;
    nationalId: string;
    email?: string;
    phoneNumber: string;
    status: string;
  };
  hasStudentAccount: boolean;
  studentAccountEmail: string | null;
  year: number;
  courses: CourseOption[];
  summary: {
    attendanceRate: number;
    totalPresentInYear: number;
    totalPresentAllTime: number;
    completedLiveSessions: number;
    completedQuizzes: number;
    totalAttempts: number;
    averageScore: number;
    totalQuizzesCount: number;
  };
  heatmap: {
    days: HeatmapDay[];
    totalPresent: number;
  };
  attendanceRecords: AttendanceRecordRow[];
  quizAttempts: QuizAttemptRow[];
  allQuizzes: CurriculumQuizRow[];
};

function gradeForPercent(pct: number) {
  if (pct >= 80)
    return { label: "Distinction", cls: "bg-emerald-100 text-emerald-800" };
  if (pct >= 65) return { label: "Merit", cls: "bg-sky-100 text-sky-800" };
  if (pct >= 50) return { label: "Pass", cls: "bg-amber-100 text-amber-800" };

  return { label: "Needs review", cls: "bg-rose-100 text-rose-800" };
}

export default function StudentAcademicsPage() {
  const params = useParams<{ id: string }>();
  const enrollmentId = params?.id ?? "";
  const currentYear = new Date().getFullYear();

  const [year, setYear] = useState(currentYear);
  const [courseId, setCourseId] = useState("");
  const [quizTab, setQuizTab] = useState<"attempts" | "curriculum">("attempts");
  const [data, setData] = useState<AcademicsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!enrollmentId) return;
    setLoading(true);
    setError("");
    try {
      const res = await api.get<{ data: AcademicsResponse }>(
        `/enrollments/admin/${enrollmentId}/academics`,
        {
          params: {
            year,
            courseId: courseId || undefined,
          },
        },
      );

      setData(res.data.data);
    } catch {
      setError("Could not load student attendance and quiz records.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [enrollmentId, year, courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const yearOptions = useMemo(() => {
    const out: number[] = [];

    for (let y = currentYear + 1; y >= currentYear - 8; y--) {
      out.push(y);
    }

    return out;
  }, [currentYear]);

  const curriculumWithAttempts = useMemo(() => {
    if (!data) return [];
    const attemptsByQuiz = new Map<string, QuizAttemptRow[]>();

    for (const att of data.quizAttempts) {
      const list = attemptsByQuiz.get(att.quizId) ?? [];

      list.push(att);
      attemptsByQuiz.set(att.quizId, list);
    }

    return data.allQuizzes
      .filter((q) => !courseId || q.courseId === courseId)
      .map((q) => {
        const list = attemptsByQuiz.get(q._id) ?? [];
        const completed = list.filter((a) => a.status === "completed");
        const best = completed.reduce<QuizAttemptRow | null>((acc, cur) => {
          if (!acc || cur.percentage > acc.percentage) return cur;

          return acc;
        }, null);

        return {
          ...q,
          attemptCount: list.length,
          completedCount: completed.length,
          bestAttempt: best,
        };
      });
  }, [data, courseId]);

  const handleExportQuizzesCsv = () => {
    if (!data) return;
    const studentName =
      `${data.enrollment.firstName} ${data.enrollment.lastName}`.trim();

    exportToCsv(
      `Quiz_scores_${data.enrollment.nationalId}_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Student",
        "National ID",
        "Quiz",
        "Course",
        "Topic",
        "Status",
        "Score",
        "Total Questions",
        "Percentage (%)",
        "Started At",
        "Completed At",
      ],
      data.quizAttempts.map((a) => [
        studentName,
        data.enrollment.nationalId,
        a.quizTitle,
        a.courseCode ? `${a.courseCode} - ${a.courseTitle}` : a.courseTitle,
        a.topicTitle,
        a.status,
        a.score,
        a.totalQuestions,
        a.percentage.toFixed(2),
        a.startedAt ? new Date(a.startedAt).toISOString() : "",
        a.completedAt ? new Date(a.completedAt).toISOString() : "",
      ]),
    );
  };

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Link
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"
          href="/enrollments"
        >
          <ArrowLeft size={18} />
          Back to enrollments
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm font-medium text-rose-700">
          {error || "Student record not found."}
        </div>
      </div>
    );
  }

  const studentName =
    `${data.enrollment.firstName} ${data.enrollment.lastName}`.trim();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"
          href="/enrollments"
        >
          <ArrowLeft size={18} />
          Back to enrollments
        </Link>

        <button
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-bold text-zinc-700 shadow-sm hover:bg-zinc-50 disabled:opacity-50"
          disabled={data.quizAttempts.length === 0}
          type="button"
          onClick={handleExportQuizzesCsv}
        >
          <FileSpreadsheet size={16} />
          Export Quiz Scores CSV
        </button>
      </div>

      {/* Student Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <User size={28} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-slate-900">
                {studentName}
              </h1>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold uppercase text-emerald-800">
                {data.enrollment.status}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              <span className="font-mono font-semibold text-slate-700">
                {data.enrollment.nationalId}
              </span>
              {data.enrollment.email ? ` · ${data.enrollment.email}` : ""}
              {data.enrollment.phoneNumber
                ? ` · ${data.enrollment.phoneNumber}`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Course filter
            </label>
            <select
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">All courses</option>
              {data.courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.code ? `${c.code} — ` : ""}
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Heatmap year
            </label>
            <div className="flex items-center gap-1">
              <button
                aria-label="Previous year"
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
                type="button"
                onClick={() => setYear((y) => y - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <select
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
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
                onClick={() => setYear((y) => y + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {!data.hasStudentAccount ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center">
          <GraduationCap className="mx-auto mb-3 text-amber-600" size={36} />
          <h2 className="text-lg font-bold text-amber-950">
            Student portal account not yet registered
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-amber-800">
            This applicant has not completed their student portal account
            registration yet, so they have no live attendance sessions or quiz
            attempts on record.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Summary Cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary">
                <Activity size={15} />
                Live attendance rate
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {data.summary.attendanceRate}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.summary.totalPresentAllTime} attended ·{" "}
                {data.summary.completedLiveSessions} completed sessions
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-700">
                <Calendar size={15} />
                Attended in {year}
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {data.summary.totalPresentInYear}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {courseId
                  ? "Filtered by selected course"
                  : "Across all courses"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-600">
                <Trophy size={15} />
                Average quiz score
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {data.summary.averageScore}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Across {data.summary.completedQuizzes} completed attempt
                {data.summary.completedQuizzes === 1 ? "" : "s"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                <BookOpenCheck size={15} />
                Quiz attempts
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {data.summary.totalAttempts}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.summary.totalQuizzesCount} quiz
                {data.summary.totalQuizzesCount === 1 ? "" : "zes"} in
                curriculum
              </p>
            </div>
          </section>

          {/* Attendance Heatmap */}
          <section className="space-y-4">
            {loading ? (
              <div className="flex h-44 items-center justify-center rounded-2xl border border-slate-200 bg-white">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <AttendanceHeatmap
                days={data.heatmap.days}
                subtitle="Daily count of live lecture sessions attended past the lecturer's attendance threshold."
                title={`Attendance heatmap (${year})`}
                year={year}
              />
            )}

            {/* Detailed Attendance Session Log */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-6 py-4">
                <h3 className="font-bold text-slate-800">
                  Attended live sessions ({data.attendanceRecords.length})
                </h3>
              </div>
              {data.attendanceRecords.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No live session attendance records found
                  {courseId ? " for this course" : ""}.
                </p>
              ) : (
                <div className="max-h-72 overflow-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="sticky top-0 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-6 py-3">Date &amp; time</th>
                        <th className="px-6 py-3">Course</th>
                        <th className="px-6 py-3">Live session</th>
                        <th className="px-6 py-3">Watch %</th>
                        <th className="px-6 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.attendanceRecords.map((rec) => {
                        const when = formatExactDateTimeTable(rec.date);

                        return (
                          <tr key={rec._id} className="hover:bg-slate-50/70">
                            <td className="whitespace-nowrap px-6 py-3 text-xs text-slate-700">
                              <span className="font-medium">{when.date}</span>
                              {when.time ? (
                                <span className="block text-slate-400">
                                  {when.time}
                                </span>
                              ) : null}
                            </td>
                            <td className="px-6 py-3 text-xs font-semibold text-slate-800">
                              {rec.courseCode ? `${rec.courseCode} · ` : ""}
                              {rec.courseTitle}
                            </td>
                            <td className="px-6 py-3 text-slate-700">
                              {rec.sessionTitle}
                            </td>
                            <td className="px-6 py-3 text-xs font-semibold text-slate-700">
                              {rec.watchPercent != null
                                ? `${rec.watchPercent}%`
                                : "—"}
                            </td>
                            <td className="px-6 py-3">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                                  rec.status === "Present"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : rec.status === "Late"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {rec.status}
                              </span>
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

          {/* Quizzes & Scores */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Quizzes &amp; scores
                </h2>
                <p className="text-xs text-slate-500">
                  Every quiz attempt and overall curriculum completion for{" "}
                  {studentName}.
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    quizTab === "attempts"
                      ? "bg-white text-primary shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                  type="button"
                  onClick={() => setQuizTab("attempts")}
                >
                  All attempts ({data.quizAttempts.length})
                </button>
                <button
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    quizTab === "curriculum"
                      ? "bg-white text-primary shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                  type="button"
                  onClick={() => setQuizTab("curriculum")}
                >
                  All quizzes ({curriculumWithAttempts.length})
                </button>
              </div>
            </div>

            {quizTab === "attempts" ? (
              data.quizAttempts.length === 0 ? (
                <p className="p-10 text-center text-sm text-slate-500">
                  This student has not attempted any quizzes yet
                  {courseId ? " in the selected course" : ""}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-6 py-3">Quiz</th>
                        <th className="px-6 py-3">Course &amp; topic</th>
                        <th className="px-6 py-3">Score</th>
                        <th className="px-6 py-3">Percentage</th>
                        <th className="px-6 py-3">Status</th>
                        <th className="px-6 py-3">Submitted / Started</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.quizAttempts.map((att) => {
                        const grade = gradeForPercent(att.percentage);
                        const when = formatExactDateTimeTable(
                          att.completedAt || att.startedAt,
                        );

                        return (
                          <tr key={att._id} className="hover:bg-slate-50/70">
                            <td className="px-6 py-4 font-bold text-slate-900">
                              {att.quizTitle}
                            </td>
                            <td className="px-6 py-4 text-xs">
                              <span className="block font-semibold text-slate-800">
                                {att.courseCode ? `${att.courseCode} · ` : ""}
                                {att.courseTitle}
                              </span>
                              <span className="text-slate-500">
                                {att.topicTitle}
                              </span>
                            </td>
                            <td className="px-6 py-4 font-mono text-sm font-bold text-slate-800">
                              {att.score} / {att.totalQuestions}
                            </td>
                            <td className="px-6 py-4">
                              {att.status === "completed" ? (
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900">
                                    {att.percentage.toFixed(1)}%
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${grade.cls}`}
                                  >
                                    {grade.label}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                                  att.status === "completed"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {att.status === "in-progress" && (
                                  <Clock size={11} />
                                )}
                                {att.status}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-6 py-4 text-xs text-slate-600">
                              <span className="block font-medium">
                                {when.date}
                              </span>
                              {when.time ? (
                                <span className="block text-slate-400">
                                  {when.time}
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : curriculumWithAttempts.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">
                No quizzes configured yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Quiz</th>
                      <th className="px-6 py-3">Course &amp; topic</th>
                      <th className="px-6 py-3">Questions</th>
                      <th className="px-6 py-3">Attempts</th>
                      <th className="px-6 py-3">Best score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {curriculumWithAttempts.map((q) => (
                      <tr key={q._id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-4 font-bold text-slate-900">
                          {q.title}
                        </td>
                        <td className="px-6 py-4 text-xs">
                          <span className="block font-semibold text-slate-800">
                            {q.courseCode ? `${q.courseCode} · ` : ""}
                            {q.courseTitle}
                          </span>
                          <span className="text-slate-500">{q.topicTitle}</span>
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-600">
                          {q.questionCount} Qs
                          {q.durationMinutes > 0
                            ? ` · ${q.durationMinutes} min`
                            : ""}
                        </td>
                        <td className="px-6 py-4 text-xs font-semibold text-slate-700">
                          {q.attemptCount > 0
                            ? `${q.attemptCount} attempt(s)`
                            : "—"}
                        </td>
                        <td className="px-6 py-4">
                          {q.bestAttempt ? (
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-slate-800">
                                {q.bestAttempt.score}/
                                {q.bestAttempt.totalQuestions}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-bold ${gradeForPercent(q.bestAttempt.percentage).cls}`}
                              >
                                {q.bestAttempt.percentage.toFixed(1)}%
                              </span>
                            </div>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                              Not attempted
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
