"use client";

import { AlertTriangle, Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";

import api from "@/services/api";

export type ReversiblePaymentTarget = {
  _id: string;
  reference: string;
  amount: number;
  baseCurrencyCode?: string;
  payerName?: string;
  methodLabel?: string;
};

const PRESET_REASONS = [
  "Duplicate entry",
  "Wrong amount entered",
  "Wrong student account",
  "Refund issued",
];

export function ReversePaymentModal({
  payment,
  onClose,
  onReversed,
}: {
  payment: ReversiblePaymentTarget | null;
  onClose: () => void;
  onReversed: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setReason("");
    setError("");
    setBusy(false);
  }, [payment?._id]);

  useEffect(() => {
    if (!payment) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [payment, busy, onClose]);

  if (!payment) return null;

  const base = payment.baseCurrencyCode ?? "USD";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();

    if (trimmed.length < 3) {
      setError("Please enter a reversal reason (at least 3 characters).");

      return;
    }

    setBusy(true);
    setError("");
    try {
      await api.post(`/payments/admin/${payment._id}/reverse`, {
        reason: trimmed,
      });
      onReversed();
      onClose();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      setError(axiosErr.response?.data?.error || "Could not reverse payment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="presentation"
    >
      <button
        aria-label="Close reversal modal"
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        type="button"
        onClick={() => {
          if (!busy) onClose();
        }}
      />
      <div
        aria-labelledby="reverse-payment-title"
        aria-modal="true"
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h2
                className="text-lg font-bold text-slate-900"
                id="reverse-payment-title"
              >
                Reverse payment
              </h2>
              <p className="font-mono text-xs text-slate-500">
                {payment.reference}
              </p>
            </div>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            disabled={busy}
            type="button"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <form className="space-y-4 p-6" onSubmit={(e) => void handleSubmit(e)}>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <p className="font-bold">
              {base} {payment.amount.toFixed(2)}
              {payment.payerName ? ` · ${payment.payerName}` : ""}
              {payment.methodLabel ? ` (${payment.methodLabel})` : ""}
            </p>
            <p className="mt-1">
              Reversing marks this transaction as <strong>reversed</strong>,
              deducts{" "}
              <strong>
                {base} {payment.amount.toFixed(2)}
              </strong>{" "}
              from the student&apos;s paid balance, and writes an immutable
              entry to the audit log.
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
              Quick presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    reason === preset
                      ? "border-rose-300 bg-rose-50 text-rose-700"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                  type="button"
                  onClick={() => {
                    setReason(preset);
                    setError("");
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-sm">
            <span className="mb-1.5 block font-bold text-slate-700">
              Reason for reversal <span className="text-rose-600">*</span>
            </span>
            <textarea
              required
              className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
              maxLength={500}
              minLength={3}
              placeholder="Explain why this payment is being reversed…"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              disabled={busy}
              type="button"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirm reversal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
