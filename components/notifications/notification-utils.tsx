"use client";

import React from "react";
import {
  Bell,
  CalendarClock,
  Megaphone,
  MessageSquare,
  Sparkles,
} from "lucide-react";

export type NotificationCategory =
  | "schedule"
  | "admin_broadcast"
  | "chat"
  | "announcement"
  | "system";

export interface NotificationItem {
  _id: string;
  title: string;
  summary?: string;
  body: string;
  category: NotificationCategory;
  priority?: "normal" | "high" | "urgent";
  senderName?: string;
  senderRole?: string;
  audienceLabel?: string;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export function stripNotificationMarkup(input: string): string {
  return String(input ?? "")
    .replace(/\[\[gold\]\]/gi, "")
    .replace(/\[\[\/gold\]\]/gi, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .trim();
}

function renderInlineSegments(
  text: string,
  variant: "body" | "title" = "body",
) {
  const regex = /(\[\[gold\]\][\s\S]*?\[\[\/gold\]\]|\*\*[^*]+\*\*)/gi;
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (/^\[\[gold\]\][\s\S]*\[\[\/gold\]\]$/i.test(part)) {
      const inner = part.replace(/^\[\[gold\]\]|\[\[\/gold\]\]$/gi, "");

      if (variant === "title") {
        return (
          <span key={idx} className="font-extrabold text-amber-600">
            {inner}
          </span>
        );
      }

      return (
        <span
          key={idx}
          className="inline-block rounded-md border border-amber-300/70 bg-amber-50 px-1.5 py-0.5 font-bold text-amber-700"
        >
          {inner}
        </span>
      );
    }

    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function FormattedNotificationText({
  text,
  variant = "body",
  className = "",
}: {
  text: string;
  variant?: "body" | "title";
  className?: string;
}) {
  if (variant === "title") {
    return (
      <span className={className}>{renderInlineSegments(text, "title")}</span>
    );
  }

  const lines = String(text ?? "").split("\n");

  return (
    <div className={`space-y-1.5 ${className}`}>
      {lines.map((line, i) => {
        const trimmed = line.trim();

        if (!trimmed) return <div key={i} className="h-1.5" />;
        const isBullet = trimmed.startsWith("• ") || trimmed.startsWith("- ");

        if (isBullet) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
              <p className="leading-relaxed">
                {renderInlineSegments(trimmed.slice(2), "body")}
              </p>
            </div>
          );
        }

        return (
          <p key={i} className="leading-relaxed">
            {renderInlineSegments(line, "body")}
          </p>
        );
      })}
    </div>
  );
}

export function getCategoryMeta(category: NotificationCategory) {
  switch (category) {
    case "schedule":
      return {
        label: "Live Schedule",
        icon: CalendarClock,
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
        iconBg: "bg-amber-50 text-amber-600 border-amber-200",
      };
    case "admin_broadcast":
      return {
        label: "Admin Broadcast",
        icon: Megaphone,
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        iconBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "chat":
      return {
        label: "Chat Message",
        icon: MessageSquare,
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
        iconBg: "bg-sky-50 text-sky-600 border-sky-200",
      };
    case "announcement":
      return {
        label: "Announcement",
        icon: Sparkles,
        badgeClass: "bg-primary/10 text-primary border-primary/20",
        iconBg: "bg-primary/10 text-primary border-primary/20",
      };
    default:
      return {
        label: "System Alert",
        icon: Bell,
        badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
        iconBg: "bg-slate-100 text-slate-600 border-slate-200",
      };
  }
}

export function formatRelativeTime(iso: string) {
  const date = new Date(iso);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));

  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);

  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);

  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);

  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
