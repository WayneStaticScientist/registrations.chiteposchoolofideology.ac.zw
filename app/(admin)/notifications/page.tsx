"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  Bold,
  CheckCheck,
  CheckCircle2,
  Eye,
  List,
  Loader2,
  Megaphone,
  Search,
  Send,
  Sparkles,
  Users,
} from "lucide-react";

import NotificationDetailModal from "@/components/notifications/NotificationDetailModal";
import {
  FormattedNotificationText,
  formatRelativeTime,
  getCategoryMeta,
  type NotificationItem,
} from "@/components/notifications/notification-utils";
import { registerFcmPushToken } from "@/lib/firebase";
import {
  getAdminNotificationRecipients,
  getAdminSentNotifications,
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  registerFcmToken,
  sendAdminNotification,
} from "@/services/api";

type AudienceOption =
  | "all"
  | "students"
  | "uncertified_students"
  | "lecturers"
  | "admins"
  | "specific";

interface RecipientOption {
  _id: string;
  name: string;
  email: string;
  role: string;
}

interface BroadcastHistoryItem {
  _id: string;
  title: string;
  summary?: string;
  body: string;
  priority: string;
  senderName: string;
  audienceLabel: string;
  createdAt: string;
  recipientCount: number;
  readCount: number;
}

export default function AdminNotificationsPage() {
  const [activeTab, setActiveTab] = useState<"compose" | "inbox">("compose");

  // Compose state
  const [audience, setAudience] = useState<AudienceOption>("students");
  const [priority, setPriority] = useState<"normal" | "high" | "urgent">(
    "high",
  );
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [actionUrl, setActionUrl] = useState("");
  const [actionLabel, setActionLabel] = useState("");
  const [sending, setSending] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);

  // Specific recipients
  const [recipients, setRecipients] = useState<RecipientOption[]>([]);
  const [recipientQuery, setRecipientQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Sent history
  const [broadcasts, setBroadcasts] = useState<BroadcastHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  // Inbox state
  const [inbox, setInbox] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [selectedNotification, setSelectedNotification] =
    useState<NotificationItem | null>(null);
  const [pushStatus, setPushStatus] = useState("default");

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushStatus(Notification.permission);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await getAdminSentNotifications();

      setBroadcasts(res.broadcasts ?? []);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const loadInbox = useCallback(async () => {
    setLoadingInbox(true);
    try {
      const res = await getMyNotifications({ page: 1, limit: 25 });

      setInbox(res.notifications ?? []);
      setUnreadCount(res.unreadCount ?? 0);
    } finally {
      setLoadingInbox(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
    void loadInbox();
  }, [loadHistory, loadInbox]);

  useEffect(() => {
    if (audience !== "specific") return;
    const t = setTimeout(() => {
      void getAdminNotificationRecipients(recipientQuery).then((res) => {
        setRecipients(res.recipients ?? []);
      });
    }, 200);

    return () => clearTimeout(t);
  }, [audience, recipientQuery]);

  const insertSnippet = (snippet: string) => {
    setBody((prev) => (prev ? `${prev}${snippet}` : snippet.trimStart()));
  };

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusFeedback(null);
    setErrorFeedback(null);

    if (!title.trim() || !body.trim()) {
      setErrorFeedback("Please provide both a title and message body.");

      return;
    }
    if (audience === "specific" && selectedIds.length === 0) {
      setErrorFeedback("Select at least one recipient.");

      return;
    }

    setSending(true);
    try {
      const res = await sendAdminNotification({
        title: title.trim(),
        body: body.trim(),
        audience,
        recipientIds: audience === "specific" ? selectedIds : undefined,
        priority,
        actionUrl: actionUrl.trim() || undefined,
        actionLabel: actionLabel.trim() || undefined,
      });

      setStatusFeedback(
        `Notification saved for ${res.savedCount} recipient(s) (${res.fcmSent} live push alerts dispatched).`,
      );
      setTitle("");
      setBody("");
      setActionUrl("");
      setActionLabel("");
      setSelectedIds([]);
      await loadHistory();
      await loadInbox();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || "Failed to dispatch notification.";

      setErrorFeedback(msg);
    } finally {
      setSending(false);
    }
  };

  const handleOpenInboxItem = async (item: NotificationItem) => {
    setSelectedNotification({ ...item, isRead: true });
    if (!item.isRead) {
      setInbox((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      await markNotificationRead(item._id).catch(() => {});
      window.dispatchEvent(new Event("notifications:refresh"));
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-amber-600">
            <Sparkles size={14} />
            Communications & FCM Push
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Notifications & Broadcast Center
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Send rich gold-formatted announcements to students, lecturers, or
            other administrators with real-time Firebase push alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pushStatus !== "granted" && pushStatus !== "denied" && (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-600"
              type="button"
              onClick={() =>
                void registerFcmPushToken(registerFcmToken, {
                  promptPermission: true,
                }).then((r) => setPushStatus(r.status))
              }
            >
              <BellRing size={14} />
              Enable Push Alerts
            </button>
          )}

          <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                activeTab === "compose"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600"
              }`}
              type="button"
              onClick={() => setActiveTab("compose")}
            >
              <Megaphone size={13} />
              Send Broadcast
            </button>
            <button
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                activeTab === "inbox"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600"
              }`}
              type="button"
              onClick={() => setActiveTab("inbox")}
            >
              <Bell size={13} />
              My Inbox
              {unreadCount > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] text-white">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {activeTab === "compose" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            {/* Composer Form */}
            <form
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3"
              onSubmit={handleSend}
            >
              <h2 className="text-lg font-bold text-slate-900">
                Compose Notification
              </h2>

              {statusFeedback && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 size={15} />
                  {statusFeedback}
                </div>
              )}

              {errorFeedback && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {errorFeedback}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Target Audience
                  </label>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-primary focus:bg-white"
                    value={audience}
                    onChange={(e) =>
                      setAudience(e.target.value as AudienceOption)
                    }
                  >
                    <option value="students">All Active Students</option>
                    <option value="uncertified_students">
                      Uncertified Active Students
                    </option>
                    <option value="lecturers">All Lecturers</option>
                    <option value="admins">All Administrators</option>
                    <option value="all">Everyone (Students + Staff)</option>
                    <option value="specific">Specific Users</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Priority
                  </label>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-primary focus:bg-white"
                    value={priority}
                    onChange={(e) =>
                      setPriority(
                        e.target.value as "normal" | "high" | "urgent",
                      )
                    }
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High (Gold Highlight)</option>
                    <option value="urgent">Urgent Alert</option>
                  </select>
                </div>
              </div>

              {audience === "specific" && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      size={14}
                    />
                    <input
                      className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-primary"
                      placeholder="Search students, lecturers, or admins..."
                      type="text"
                      value={recipientQuery}
                      onChange={(e) => setRecipientQuery(e.target.value)}
                    />
                  </div>
                  <div className="max-h-40 space-y-1 overflow-y-auto">
                    {recipients.map((r) => {
                      const checked = selectedIds.includes(r._id);

                      return (
                        <label
                          key={r._id}
                          className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                            checked
                              ? "bg-emerald-50 text-emerald-900"
                              : "hover:bg-white"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              checked={checked}
                              className="rounded border-slate-300 text-primary"
                              type="checkbox"
                              onChange={() => toggleRecipient(r._id)}
                            />
                            <span className="font-semibold">{r.name}</span>
                            <span className="text-slate-400">{r.email}</span>
                          </div>
                          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                            {r.role}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-[11px] font-semibold text-primary">
                    {selectedIds.length} recipient(s) selected
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Notification Title (supports [[gold]]...[[/gold]])
                </label>
                <input
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800 outline-none focus:border-primary focus:bg-white"
                  placeholder="e.g. Important: [[gold]]Examination Timetable Released[[/gold]]"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Formatted Message Body
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-100"
                      type="button"
                      onClick={() =>
                        insertSnippet(" [[gold]]Gold Highlight[[/gold]] ")
                      }
                    >
                      <Sparkles size={11} />+ Gold Text
                    </button>
                    <button
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      type="button"
                      onClick={() => insertSnippet(" **Bold Text** ")}
                    >
                      <Bold size={11} />+ Bold
                    </button>
                    <button
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      type="button"
                      onClick={() => insertSnippet("\n• Key point here")}
                    >
                      <List size={11} />+ Bullet
                    </button>
                  </div>
                </div>
                <textarea
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none focus:border-primary focus:bg-white"
                  placeholder="Write your announcement here. Use [[gold]]gold text[[/gold]] and **bold text** for emphasis."
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Action Link (optional)
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-primary focus:bg-white"
                    placeholder="e.g. /schedules or /bursary"
                    type="text"
                    value={actionUrl}
                    onChange={(e) => setActionUrl(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Button Label (optional)
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-primary focus:bg-white"
                    placeholder="e.g. Open Schedules"
                    type="text"
                    value={actionLabel}
                    onChange={(e) => setActionLabel(e.target.value)}
                  />
                </div>
              </div>

              <button
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-primary/90 disabled:opacity-50"
                disabled={sending}
                type="submit"
              >
                {sending ? (
                  <Loader2 className="animate-spin" size={16} />
                ) : (
                  <Send size={16} />
                )}
                {sending
                  ? "Sending Broadcast..."
                  : "Send Notification & Push Alert"}
              </button>
            </form>

            {/* Live Gold Preview */}
            <div className="space-y-4 rounded-2xl border border-amber-200/70 bg-white p-6 shadow-sm lg:col-span-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600">
                <Eye size={14} />
                Live Notification Preview
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70">
                <div className="h-1.5 bg-gradient-to-r from-emerald-600 via-amber-500 to-emerald-700" />
                <div className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                      Admin Broadcast
                    </span>
                    <span className="text-[11px] font-semibold uppercase text-amber-700">
                      {priority}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900">
                    <FormattedNotificationText
                      text={
                        title ||
                        "[[gold]]Sample Gold Headline[[/gold]] for Recipients"
                      }
                      variant="title"
                    />
                  </h3>

                  <div className="rounded-xl border border-amber-200/60 bg-white p-4 text-sm text-slate-700">
                    <FormattedNotificationText
                      text={
                        body ||
                        "Use [[gold]]gold highlights[[/gold]] and **bold formatting** to make key dates, requirements, and announcements stand out clearly."
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sent Broadcast History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Sent Broadcast History
            </h2>

            {loadingHistory ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : broadcasts.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No admin broadcasts sent yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {broadcasts.map((b) => (
                  <div
                    key={b._id}
                    className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                          {b.audienceLabel || "Broadcast"}
                        </span>
                        <span className="text-xs text-slate-400">
                          {formatRelativeTime(b.createdAt)} · by {b.senderName}
                        </span>
                      </div>
                      <h3 className="mt-1 font-bold text-slate-900">
                        <FormattedNotificationText
                          text={b.title}
                          variant="title"
                        />
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">
                        {b.summary}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700">
                        <Users size={13} />
                        {b.readCount}/{b.recipientCount} read
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Admin Notifications Inbox
            </h2>
            {unreadCount > 0 && (
              <button
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700"
                type="button"
                onClick={() => {
                  setInbox((p) => p.map((n) => ({ ...n, isRead: true })));
                  setUnreadCount(0);
                  void markAllNotificationsRead();
                  window.dispatchEvent(new Event("notifications:refresh"));
                }}
              >
                <CheckCheck size={14} />
                Mark all read
              </button>
            )}
          </div>

          {loadingInbox ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
          ) : inbox.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
              Your inbox is empty.
            </div>
          ) : (
            <div className="space-y-3">
              {inbox.map((item) => {
                const meta = getCategoryMeta(item.category);
                const Icon = meta.icon;

                return (
                  <button
                    key={item._id}
                    className={`flex w-full items-start gap-4 rounded-2xl border p-5 text-left shadow-sm transition-all hover:border-amber-300 ${
                      !item.isRead
                        ? "border-amber-300 bg-amber-50/30"
                        : "border-slate-200 bg-white"
                    }`}
                    type="button"
                    onClick={() => void handleOpenInboxItem(item)}
                  >
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.iconBg}`}
                    >
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase text-slate-400">
                          {meta.label}
                        </span>
                        <span className="text-xs text-slate-400">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <h3 className="mt-1 font-bold text-slate-900">
                        <FormattedNotificationText
                          text={item.title}
                          variant="title"
                        />
                      </h3>
                      <p className="mt-0.5 text-sm text-slate-600 line-clamp-2">
                        <FormattedNotificationText
                          text={item.summary || item.body}
                          variant="title"
                        />
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <NotificationDetailModal
        notification={selectedNotification}
        onClose={() => setSelectedNotification(null)}
      />
    </div>
  );
}
