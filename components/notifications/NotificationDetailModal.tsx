"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Clock, ShieldCheck, User, X } from "lucide-react";

import {
  FormattedNotificationText,
  getCategoryMeta,
  type NotificationItem,
} from "./notification-utils";

export default function NotificationDetailModal({
  notification,
  onClose,
}: {
  notification: NotificationItem | null;
  onClose: () => void;
}) {
  const router = useRouter();

  if (!notification) return null;

  const meta = getCategoryMeta(notification.category);
  const Icon = meta.icon;
  const courseCode = notification.metadata?.courseCode as string | undefined;
  const courseTitle = notification.metadata?.courseTitle as string | undefined;
  const startTime = notification.metadata?.startTime as string | undefined;
  const threshold = notification.metadata?.attendanceThresholdPercent as
    | number
    | undefined;
  const roomName = notification.metadata?.roomName as string | undefined;

  const hasAction =
    notification.actionUrl && notification.actionUrl !== "/notifications";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
        role="presentation"
        onClick={onClose}
      />

      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div
          className={`h-1.5 w-full ${
            notification.priority === "urgent"
              ? "bg-gradient-to-r from-rose-500 via-amber-500 to-rose-600"
              : "bg-gradient-to-r from-emerald-600 via-amber-500 to-emerald-700"
          }`}
        />

        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${meta.iconBg}`}
            >
              <Icon size={21} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>

                {notification.priority === "urgent" && (
                  <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                    Urgent
                  </span>
                )}
                {notification.priority === "high" && (
                  <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                    Important
                  </span>
                )}
              </div>

              <h2 className="mt-2 text-lg font-bold leading-snug text-slate-900 sm:text-xl">
                <FormattedNotificationText
                  text={notification.title}
                  variant="title"
                />
              </h2>
            </div>
          </div>

          <button
            aria-label="Close notification"
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            type="button"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                {notification.senderRole === "admin" ? (
                  <ShieldCheck size={14} />
                ) : (
                  <User size={14} />
                )}
              </div>
              <span>
                From{" "}
                <strong className="font-bold text-slate-900">
                  {notification.senderName || "Chitepo System"}
                </strong>
                {notification.senderRole ? (
                  <span className="ml-1 capitalize text-slate-400">
                    ({notification.senderRole})
                  </span>
                ) : null}
                {notification.audienceLabel ? (
                  <span className="ml-2 rounded-md bg-emerald-100/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    {notification.audienceLabel}
                  </span>
                ) : null}
              </span>
            </div>

            <span className="inline-flex items-center gap-1 text-slate-500">
              <Clock size={13} />
              {new Date(notification.createdAt).toLocaleString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>

          <div className="rounded-2xl border border-amber-200/60 bg-gradient-to-br from-white via-amber-50/20 to-white p-5 text-sm text-slate-700 shadow-sm">
            <FormattedNotificationText text={notification.body} />
          </div>

          {(courseCode || startTime || threshold || roomName) && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {courseCode && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Course
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-amber-700">
                    {courseCode} {courseTitle ? `— ${courseTitle}` : ""}
                  </p>
                </div>
              )}
              {startTime && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Scheduled Start
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-800">
                    {new Date(startTime).toLocaleString()}
                  </p>
                </div>
              )}
              {typeof threshold === "number" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Attendance Threshold
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-700">
                    Minimum {threshold}% watch time
                  </p>
                </div>
              )}
              {roomName && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Chat Room
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-800">
                    {roomName}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
          <button
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            type="button"
            onClick={onClose}
          >
            Close
          </button>

          {hasAction && notification.actionUrl && (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-primary/90"
              type="button"
              onClick={() => {
                const url = notification.actionUrl!;

                onClose();
                if (url.startsWith("http")) {
                  window.open(url, "_blank", "noopener,noreferrer");
                } else {
                  router.push(url);
                }
              }}
            >
              <span>{notification.actionLabel || "Open"}</span>
              <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
