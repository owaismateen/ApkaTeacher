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
      className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition"
      style={{
        backgroundColor: enabled
          ? "rgba(255, 174, 0, 0.15)"
          : "var(--app-card-elevated)",
        borderColor: enabled ? "#FFAE00" : "var(--app-border)",
        color: enabled ? "var(--app-accent-secondary)" : "var(--app-muted)",
      }}
    >
      {enabled ? (
        <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
      ) : (
        <ShieldOff className="h-3.5 w-3.5" strokeWidth={2} />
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
      className={`mb-4 rounded-[25px] border-2 p-3.5 sm:p-4 ${
        isTabWarning
          ? "border-[#FFAE00] bg-[#FFAE00]/10"
          : "border-[#FF8000] bg-[#FF8000]/10"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <ShieldAlert
            className={`mt-0.5 h-5 w-5 shrink-0 ${
              isTabWarning ? "text-[#FFAE00]" : "text-[#FF8000]"
            }`}
            strokeWidth={2}
          />
          <div className="space-y-1">
            <p
              className={`text-xs font-bold uppercase tracking-wider ${
                isTabWarning ? "text-[#FFAE00]" : "text-[#FF8000]"
              }`}
            >
              {isTabWarning
                ? "Active Focus Guard — Stay on This Lesson"
                : "Aapka Teacher Check-In"}
            </p>
            <p
              dir="rtl"
              className="urdu-text text-right text-sm sm:text-base"
              style={{ color: "var(--app-text)" }}
            >
              {alert.urdu}
            </p>
            <p className="text-xs" style={{ color: "var(--app-muted)" }}>
              {alert.roman}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss focus alert"
          className="rounded-[25px] border-2 p-1 transition hover:border-[#FF8000]"
          style={{
            borderColor: "var(--app-border)",
            color: "var(--app-text)",
          }}
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
