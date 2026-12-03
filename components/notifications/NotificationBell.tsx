"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  CheckCheck,
  ExternalLink,
  Sparkles,
  X,
} from "lucide-react";

import NotificationDetailModal from "./NotificationDetailModal";
import {
  FormattedNotificationText,
  formatRelativeTime,
  getCategoryMeta,
  stripNotificationMarkup,
  type NotificationItem,
} from "./notification-utils";

import {
  initFirebaseAnalytics,
  listenForegroundFcmMessages,
  registerFcmPushToken,
} from "@/lib/firebase";
import {
  getMyNotifications,
  getNotificationDetail,
  markAllNotificationsRead,
  markNotificationRead,
  registerFcmToken,
} from "@/services/api";

export default function NotificationBell() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const [permState, setPermState] = useState<string>("default");
  const [enablingPush, setEnablingPush] = useState(false);
  const [liveToast, setLiveToast] = useState<{
    title: string;
    body: string;
    notificationId?: string;
    actionUrl?: string;
  } | null>(null);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const initialLoadRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setMounted(true);
  }, []);

  const showDesktopPopup = useCallback(
    (title: string, body: string, actionUrl?: string) => {
      if (
        typeof window === "undefined" ||
        !("Notification" in window) ||
        Notification.permission !== "granted"
      ) {
        return;
      }
      try {
        const n = new Notification(title, {
          body,
          icon: "/apple-touch-icon.png",
        });

        n.onclick = () => {
          window.focus();
          router.push(actionUrl || "/notifications");
          n.close();
        };
      } catch {
        /* ignore */
      }
    },
    [router],
  );

  const announceNewNotification = useCallback(
    (payload: {
      id?: string;
      title: string;
      body: string;
      actionUrl?: string;
    }) => {
      if (payload.id) {
        if (seenIdsRef.current.has(payload.id)) return;
        seenIdsRef.current.add(payload.id);
      }
      const cleanTitle = stripNotificationMarkup(payload.title);
      const cleanBody = stripNotificationMarkup(payload.body);

      setLiveToast({
        title: cleanTitle,
        body: cleanBody,
        notificationId: payload.id,
        actionUrl: payload.actionUrl,
      });
      showDesktopPopup(cleanTitle, cleanBody, payload.actionUrl);
    },
    [showDesktopPopup],
  );

  const loadRecent = useCallback(async () => {
    try {
      const res = await getMyNotifications({ limit: 10, page: 1 });
      const fetched: NotificationItem[] = res.notifications ?? [];

      setItems(fetched);
      setUnreadCount(res.unreadCount ?? 0);

      if (!initialLoadRef.current) {
        initialLoadRef.current = true;
        for (const item of fetched) {
          seenIdsRef.current.add(item._id);
        }
      } else {
        for (const item of fetched) {
          if (!item.isRead && !seenIdsRef.current.has(item._id)) {
            announceNewNotification({
              id: item._id,
              title: item.title,
              body: item.summary || item.body,
              actionUrl: item.actionUrl,
            });
          } else {
            seenIdsRef.current.add(item._id);
          }
        }
      }
    } catch {
      /* ignore transient fetch errors */
    }
  }, [announceNewNotification]);

  useEffect(() => {
    void loadRecent();
    const timer = setInterval(() => void loadRecent(), 8_000);
    const onRefresh = () => void loadRecent();

    window.addEventListener("notifications:refresh", onRefresh);

    return () => {
      clearInterval(timer);
      window.removeEventListener("notifications:refresh", onRefresh);
    };
  }, [loadRecent]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermState(Notification.permission);
    }
    void initFirebaseAnalytics();
    void registerFcmPushToken(registerFcmToken, {
      promptPermission: true,
    }).then((res) => {
      setPermState(res.status);
    });

    let unsub: () => void = () => {};

    void listenForegroundFcmMessages((payload) => {
      const title =
        payload.notification?.title ||
        payload.data?.title ||
        "New Notification";
      const body = payload.notification?.body || payload.data?.body || "";

      announceNewNotification({
        id: payload.data?.notificationId,
        title,
        body,
        actionUrl: payload.data?.actionUrl,
      });
      void loadRecent();
    }).then((fn) => {
      unsub = fn;
    });

    return () => unsub();
  }, [announceNewNotification, loadRecent]);

  useEffect(() => {
    if (!liveToast) return;
    const t = setTimeout(() => setLiveToast(null), 8000);

    return () => clearTimeout(t);
  }, [liveToast]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onClickOutside);

    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const handleEnablePush = async () => {
    setEnablingPush(true);
    try {
      const res = await registerFcmPushToken(registerFcmToken, {
        promptPermission: true,
      });

      setPermState(res.status);
    } finally {
      setEnablingPush(false);
    }
  };

  const handleOpenItem = async (item: NotificationItem) => {
    setOpen(false);
    setSelected({ ...item, isRead: true });
    if (!item.isRead) {
      setItems((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        await markNotificationRead(item._id);
      } catch {
        /* ignore */
      }
    }
  };

  const handleOpenById = async (id?: string) => {
    setLiveToast(null);
    if (!id) {
      router.push("/notifications");

      return;
    }
    try {
      const res = await getNotificationDetail(id);

      if (res.notification) {
        setSelected(res.notification);
        void loadRecent();
      }
    } catch {
      router.push("/notifications");
    }
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await markAllNotificationsRead();
    } catch {
      void loadRecent();
    }
  };

  return (
    <>
      <div ref={dropdownRef} className="relative flex items-center gap-2">
        {permState === "default" && (
          <button
            className="hidden items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800 transition-colors hover:bg-amber-100 sm:inline-flex"
            disabled={enablingPush}
            type="button"
            onClick={handleEnablePush}
          >
            <BellRing className="text-amber-600" size={13} />
            {enablingPush ? "Enabling..." : "Enable Alerts"}
          </button>
        )}

        <button
          aria-label="Notifications"
          className="relative rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary"
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            void loadRecent();
          }}
        >
          <Bell size={22} />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-amber-500 px-1 text-[10px] font-extrabold text-white shadow-sm">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="fixed right-4 top-20 z-[150] w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:right-0 sm:top-12">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <Sparkles className="text-amber-500" size={15} />
                <span className="text-sm font-bold text-slate-900">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                    {unreadCount} new
                  </span>
                )}
              </div>

              {unreadCount > 0 && (
                <button
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  type="button"
                  onClick={handleMarkAllRead}
                >
                  <CheckCheck size={13} />
                  Mark all read
                </button>
              )}
            </div>

            {permState === "default" && (
              <div className="flex items-center justify-between gap-2 border-b border-amber-200/60 bg-amber-50/70 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-amber-900">
                  <BellRing className="shrink-0 text-amber-600" size={14} />
                  <span>Turn on live push alerts</span>
                </div>
                <button
                  className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-600 disabled:opacity-50"
                  disabled={enablingPush}
                  type="button"
                  onClick={handleEnablePush}
                >
                  {enablingPush ? "Enabling..." : "Enable"}
                </button>
              </div>
            )}

            <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {items.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-400">
                  You are all caught up. No notifications yet.
                </div>
              ) : (
                items.map((item) => {
                  const meta = getCategoryMeta(item.category);
                  const Icon = meta.icon;

                  return (
                    <button
                      key={item._id}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                        !item.isRead ? "bg-amber-50/30" : ""
                      }`}
                      type="button"
                      onClick={() => void handleOpenItem(item)}
                    >
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.iconBg}`}
                      >
                        <Icon size={15} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {meta.label}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-bold leading-snug text-slate-900 line-clamp-1">
                          <FormattedNotificationText
                            text={item.title}
                            variant="title"
                          />
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                          <FormattedNotificationText
                            text={item.summary || item.body}
                            variant="title"
                          />
                        </p>
                      </div>
                      {!item.isRead && (
                        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 text-center">
              <Link
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                href="/notifications"
                onClick={() => setOpen(false)}
              >
                <span>Open Notification Center</span>
                <ExternalLink size={12} />
              </Link>
            </div>
          </div>
        )}
      </div>

      {mounted &&
        liveToast &&
        createPortal(
          <div className="fixed bottom-5 right-5 z-[220] w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-amber-300/80 bg-white shadow-2xl">
            <div className="h-1 bg-gradient-to-r from-emerald-600 via-amber-500 to-emerald-600" />
            <div className="flex items-start gap-3 p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600">
                <BellRing size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-amber-700">
                  {liveToast.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                  {liveToast.body}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-white"
                    type="button"
                    onClick={() =>
                      void handleOpenById(liveToast.notificationId)
                    }
                  >
                    Read Full Alert
                  </button>
                  <Link
                    className="text-[11px] font-semibold text-primary hover:underline"
                    href={liveToast.actionUrl || "/notifications"}
                    onClick={() => setLiveToast(null)}
                  >
                    Open
                  </Link>
                </div>
              </div>
              <button
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                type="button"
                onClick={() => setLiveToast(null)}
              >
                <X size={14} />
              </button>
            </div>
          </div>,
          document.body,
        )}

      {mounted &&
        selected &&
        createPortal(
          <NotificationDetailModal
            notification={selected}
            onClose={() => setSelected(null)}
          />,
          document.body,
        )}
    </>
  );
}
