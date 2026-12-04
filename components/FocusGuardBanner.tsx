"use client";

import React from "react";
import { ShieldAlert, ShieldCheck, ShieldOff, X } from "lucide-react";
import type { FocusGuardAlert } from "@/hooks/useStudyFocusGuard";

export function FocusGuardToggle({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={enabled}
      className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition"
      style={{
        backgroundColor: enabled
          ? "rgba(16, 185, 129, 0.14)"
          : "var(--app-card-elevated)",
        borderColor: enabled ? "#10B981" : "var(--app-border)",
        color: enabled ? "#34D399" : "var(--app-muted)",
      }}
    >
      {enabled ? (
        <ShieldCheck className="h-3.5 w-3.5" />
      ) : (
        <ShieldOff className="h-3.5 w-3.5" />
      )}
      <span>Focus Guard: {enabled ? "ON" : "OFF"}</span>
    </button>
  );
}

export function FocusGuardBanner({
  alert,
  onDismiss,
}: {
  alert: FocusGuardAlert | null;
  onDismiss: () => void;
}) {
  if (!alert) {
    return null;
  }

  const isTabWarning = alert.type === "tab_switch";

  return (
    <div
      role="status"
      aria-live="assertive"
      className={`mb-4 rounded-2xl border p-3.5 sm:p-4 ${
        isTabWarning
          ? "border-amber-500/60 bg-amber-500/15"
          : "border-emerald-500/60 bg-emerald-500/15"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <ShieldAlert
            className={`mt-0.5 h-5 w-5 shrink-0 ${
              isTabWarning ? "text-amber-400" : "text-emerald-400"
            }`}
          />
          <div className="space-y-1">
            <p
              className={`text-xs font-bold uppercase tracking-wider ${
                isTabWarning ? "text-amber-300" : "text-emerald-300"
              }`}
            >
              {isTabWarning
                ? "Active Focus Guard — Stay on This Lesson"
                : "Aapka Teacher Check-In"}
            </p>
            <p dir="rtl" className="urdu-text text-right text-sm sm:text-base">
              {alert.urdu}
            </p>
            <p className="text-xs opacity-90">{alert.roman}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss focus alert"
          className="rounded-lg border p-1 transition hover:opacity-80"
          style={{
            borderColor: "var(--app-border)",
            color: "var(--app-text)",
          }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
