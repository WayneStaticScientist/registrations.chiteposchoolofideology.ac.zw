"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, BellRing, RefreshCw, X } from "lucide-react";

import { registerFcmPushToken } from "@/lib/firebase";
import { registerFcmToken } from "@/services/api";

export default function PushPermissionBanner() {
  const [permState, setPermState] = useState<string>("granted");
  const [enabling, setEnabling] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const syncStatus = () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermState("unsupported");

      return;
    }
    setPermState(Notification.permission);
  };

  useEffect(() => {
    syncStatus();
    const onFocus = () => syncStatus();
    const onPushChanged = () => syncStatus();

    window.addEventListener("focus", onFocus);
    window.addEventListener("notifications:push-status", onPushChanged);

    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("notifications:push-status", onPushChanged);
    };
  }, []);

  if (dismissed || permState === "granted" || permState === "unsupported") {
    return null;
  }

  const handleEnable = async () => {
    setEnabling(true);
    try {
      const res = await registerFcmPushToken(registerFcmToken, {
        promptPermission: true,
      });

      setPermState(res.status);
      window.dispatchEvent(new Event("notifications:push-status"));
    } finally {
      setEnabling(false);
    }
  };

  const isDenied = permState === "denied";

  return (
    <div
      className={`shrink-0 border-b px-4 py-2.5 sm:px-6 lg:px-10 ${
        isDenied
          ? "border-rose-200 bg-rose-50/90 text-rose-900"
          : "border-amber-200 bg-gradient-to-r from-amber-50 via-amber-50/80 to-emerald-50/40 text-amber-950"
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              isDenied
                ? "bg-rose-100 text-rose-600"
                : "bg-amber-100 text-amber-600"
            }`}
          >
            {isDenied ? <AlertTriangle size={15} /> : <BellRing size={15} />}
          </div>
          <p className="font-medium leading-snug">
            {isDenied ? (
              <>
                <strong className="font-bold">
                  Push notifications are blocked.
                </strong>{" "}
                Allow Notifications in your browser&apos;s site permissions so
                you receive real-time administrative updates.
              </>
            ) : (
              <>
                <strong className="font-bold text-amber-800">
                  Live notifications are disabled.
                </strong>{" "}
                Enable push alerts now so you receive real-time admin and system
                updates.
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isDenied ? (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100/60"
              type="button"
              onClick={syncStatus}
            >
              <RefreshCw size={12} />
              Recheck
            </button>
          ) : (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-amber-600 disabled:opacity-50"
              disabled={enabling}
              type="button"
              onClick={() => void handleEnable()}
            >
              <BellRing size={13} />
              {enabling ? "Enabling..." : "Enable Notifications"}
            </button>
          )}

          <button
            aria-label="Dismiss warning"
            className="rounded-lg p-1 text-slate-400 hover:bg-black/5 hover:text-slate-700"
            type="button"
            onClick={() => setDismissed(true)}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
