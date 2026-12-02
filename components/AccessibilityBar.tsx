"use client";

import React, { useState } from "react";
import {
  BookOpen,
  Contrast,
  GraduationCap,
  Headphones,
  Moon,
  SlidersHorizontal,
  Square,
  Type,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { OnboardingCard } from "@/components/OnboardingCard";
import type { AccessibilityMode } from "@/types";

const MODE_OPTIONS: Array<{
  id: AccessibilityMode;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "standard", label: "Standard", shortLabel: "Std", icon: Moon },
  { id: "dyslexia", label: "Dyslexia", shortLabel: "Dys", icon: Type },
  { id: "low-vision", label: "Low-Vision", shortLabel: "High", icon: Contrast },
  { id: "voice", label: "Voice", shortLabel: "Voice", icon: Headphones },
];

export function formatStudyLevelLabel(grade?: string | null): string {
  if (!grade) {
    return "";
  }
  if (/^(9|10|11|12)$/.test(grade.trim())) {
    return `Class ${grade.trim()}`;
  }
  return grade.trim();
}

export function AccessibilityBar() {
  const { mode, setMode, student, isSpeaking, stopSpeaking } =
    useAccessibility();
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const isLowVision = mode === "low-vision";
  const isDyslexia = mode === "dyslexia";

  return (
    <>
      <header
        className={`no-print sticky top-0 z-40 w-full backdrop-blur-md ${
          isLowVision ? "border-b-4 border-[#FACC15]" : "border-b"
        }`}
        style={{
          backgroundColor: "var(--app-bg)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-2.5 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  isLowVision ? "border-2 border-[#FACC15]" : "border"
                }`}
                style={{
                  backgroundColor: "var(--app-card)",
                  borderColor: "var(--app-accent)",
                }}
              >
                <BookOpen
                  className="h-5 w-5"
                  style={{ color: "var(--app-accent)" }}
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight sm:text-base">
                  Aapka Teacher
                </p>
                <p
                  className="truncate text-xs"
                  style={{ color: "var(--app-muted)" }}
                >
                  {student
                    ? `${student.name} • ${formatStudyLevelLabel(student.grade)} • ${student.board}`
                    : "Urdu Voice & Vision AI Study Tutor"}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isSpeaking && (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  aria-label="Stop Urdu Audio"
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    isLowVision ? "border-2 border-[#FACC15]" : "border"
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    color: "var(--app-accent)",
                    borderColor: "var(--app-accent)",
                  }}
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              )}

              {student && (
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(true)}
                  title="Edit Study Level, Focus or Switch Profile"
                  aria-label="Edit Study Level, Focus or Switch Profile"
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    isLowVision ? "border-2 border-[#FACC15] min-h-[44px]" : "border"
                  }`}
                  style={{
                    backgroundColor: "var(--app-card)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Profile</span>
                  <SlidersHorizontal className="h-3 w-3 opacity-75" />
                </button>
              )}
            </div>
          </div>

          <nav
            aria-label="Accessibility Modes"
            className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center"
          >
            {MODE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = mode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => void setMode(option.id)}
                  aria-pressed={active}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
                    isLowVision
                      ? "min-h-[48px] border-2 text-sm"
                      : isDyslexia
                        ? "border px-3 py-2"
                        : "border"
                  }`}
                  style={{
                    backgroundColor: active
                      ? "var(--app-accent)"
                      : "var(--app-card)",
                    color: active
                      ? isDyslexia
                        ? "#FFFFFF"
                        : "#09090B"
                      : "var(--app-text)",
                    borderColor: active
                      ? "var(--app-accent)"
                      : "var(--app-border)",
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="sm:hidden">{option.shortLabel}</span>
                  <span className="hidden sm:inline">{option.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {isProfileModalOpen && student && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Learner Profile"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-xl">
            <OnboardingCard
              editingStudent={student}
              onClose={() => setIsProfileModalOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  );
}
