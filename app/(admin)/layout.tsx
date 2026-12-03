"use client";

import { Menu, MessageSquare, PanelLeftClose, PanelLeftOpen, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Sidebar } from "@/components/admin/Sidebar";
import NotificationBell from "@/components/notifications/NotificationBell";
import PushPermissionBanner from "@/components/notifications/PushPermissionBanner";
import api, { getMyChatRooms } from "@/services/api";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const router = useRouter();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("chitepo_admin_sidebar_expanded");
      if (saved === "false") setIsExpanded(false);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const handleSetExpanded = (next: boolean) => {
    setIsExpanded(next);
    try {
      window.localStorage.setItem("chitepo_admin_sidebar_expanded", String(next));
    } catch {
      /* ignore storage errors */
    }
  };

  useEffect(() => {
    const verify = async () => {
      try {
        await api.get("/users/admin/dashboard/stats");
        setCheckingAuth(false);
      } catch {
        router.replace("/login");
      }
    };

    verify();
  }, [router]);

  useEffect(() => {
    if (checkingAuth) return;
    let active = true;
    const loadUnread = async () => {
      try {
        const res = await getMyChatRooms();

        if (!active) return;
        const rooms = (res?.rooms ?? []) as Array<{ unreadCount?: number }>;

        setUnreadMessages(
          rooms.reduce((sum, room) => sum + (room.unreadCount ?? 0), 0),
        );
      } catch {
        /* ignore badge poll errors */
      }
    };

    void loadUnread();
    const timer = setInterval(() => void loadUnread(), 15_000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [checkingAuth]);

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 text-slate-800">
      <Sidebar
        isExpanded={isExpanded}
        isMobileOpen={isMobileOpen}
        setIsExpanded={handleSetExpanded}
        setIsMobileOpen={setIsMobileOpen}
      />

      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-30 flex h-20 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 shadow-sm lg:px-10">
          <div className="flex items-center gap-4">
            <button
              aria-label="Open menu"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              type="button"
              onClick={() => setIsMobileOpen(true)}
            >
              <Menu size={24} />
            </button>
            <button
              aria-label={isExpanded ? "Collapse sidebar" : "Expand sidebar"}
              className="hidden rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 lg:inline-flex"
              title={isExpanded ? "Collapse sidebar" : "Expand sidebar"}
              type="button"
              onClick={() => handleSetExpanded(!isExpanded)}
            >
              {isExpanded ? <PanelLeftClose size={22} /> : <PanelLeftOpen size={22} />}
            </button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                Administration
              </p>
              <h2 className="text-lg font-bold text-slate-800 md:text-xl">
                Registrations portal
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Link
              aria-label="Messages"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
              href="/messages"
              title="Messages"
            >
              <MessageSquare size={19} />
              {unreadMessages > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white shadow">
                  {unreadMessages > 99 ? "99+" : unreadMessages}
                </span>
              )}
            </Link>
            <NotificationBell />
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary">
              <User size={20} />
            </div>
          </div>
        </header>

        <PushPermissionBanner />

        <main className="flex-1 overflow-y-auto p-6 lg:p-10">{children}</main>
      </div>
    </div>
  );
}
