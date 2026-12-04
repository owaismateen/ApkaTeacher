"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Contrast,
  GraduationCap,
  Headphones,
  LogOut,
  Moon,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Square,
  Type,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { OnboardingCard } from "@/components/OnboardingCard";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { audioController } from "@/lib/audioController";
import { clearGuest, isGuest } from "@/lib/auth/guest";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";
import type { AccessibilityMode } from "@/types";

const MODE_OPTIONS: Array<{
  id: AccessibilityMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    id: "standard",
    label: "Standard",
    description: "Balanced dark UI for everyday studying.",
    icon: Moon,
  },
  {
    id: "dyslexia",
    label: "Dyslexia",
    description: "Warm cream background & wider spacing for easier reading.",
    icon: Type,
  },
  {
    id: "low-vision",
    label: "Low-Vision",
    description: "High-contrast black & amber borders for maximum visibility.",
    icon: Contrast,
  },
  {
    id: "voice",
    label: "Voice",
    description: "Hands-free audio narration with Spacebar play/pause shortcuts.",
    icon: Headphones,
  },
];

export function formatStudyLevelLabel(grade?: string | null): string {
  if (!grade || grade.trim() === "" || grade.trim().toLowerCase() === "general") {
    return "";
  }
  if (/^(9|10|11|12)$/.test(grade.trim())) {
    return `Class ${grade.trim()}`;
  }
  return grade.trim();
}

export function AccessibilityBar() {
  const router = useRouter();
  const {
    mode,
    setMode,
    student,
    resetStudent,
    isSpeaking,
    stopSpeaking,
    focusGuardEnabled,
    toggleFocusGuard,
  } = useAccessibility();
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isModeMenuOpen, setIsModeMenuOpen] = useState(false);
  const [isGuestUser, setIsGuestUser] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let mounted = true;
    async function resolveGuestStatus() {
      const guestFlag = isGuest();
      const supabase = getBrowserSupabase();
      if (!supabase) {
        if (mounted) setIsGuestUser(guestFlag);
        return;
      }
      try {
        const { data } = await supabase.auth.getSession();
        if (mounted) {
          setIsGuestUser(!data.session && guestFlag);
        }
      } catch {
        if (mounted) setIsGuestUser(guestFlag);
      }
    }
    void resolveGuestStatus();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsModeMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsModeMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const currentModeOption =
    MODE_OPTIONS.find((opt) => opt.id === mode) ?? MODE_OPTIONS[0];
  const studyLabel = formatStudyLevelLabel(student?.grade);

  const handleLogout = async () => {
    audioController.stop();
    stopSpeaking();
    clearGuest();
    resetStudent();
    if (typeof window !== "undefined") {
      localStorage.removeItem("aapka_teacher_student");
      localStorage.removeItem("aapka_teacher_student_profile");
      localStorage.removeItem("aapka_teacher_student_id");
    }
    const supabase = getBrowserSupabase();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
      }
    }
    router.push("/");
  };

  return (
    <>
      <header
        className="no-print sticky top-0 z-40 w-full border-b-2"
        style={{
          backgroundColor: "var(--app-bg)",
          borderColor: "var(--app-border)",
          color: "var(--app-text)",
        }}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-6">
          <BrandLogo
            size="sm"
            subtitle={
              student
                ? studyLabel
                  ? `${student.name} • ${studyLabel}`
                  : student.name
                : "Your Bilingual Urdu & English AI Study Partner."
            }
          />

          <div className="flex flex-wrap items-center justify-end gap-2">
            {isSpeaking && (
              <button
                type="button"
                onClick={() => {
                  audioController.stop();
                  stopSpeaking();
                }}
                aria-label="Stop Urdu Audio"
                className="relative z-30 inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 text-sm font-medium text-[#101010] transition hover:bg-[#FF8000]"
              >
                <Square className="h-3.5 w-3.5 fill-current shrink-0" strokeWidth={2} />
                <span>Stop</span>
              </button>
            )}

            <div className="group relative">
              <button
                type="button"
                onClick={toggleFocusGuard}
                aria-pressed={focusGuardEnabled}
                className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FF8000]"
                style={{
                  backgroundColor: focusGuardEnabled
                    ? "rgba(255, 174, 0, 0.14)"
                    : "var(--app-card)",
                  borderColor: focusGuardEnabled ? "#FFAE00" : "var(--app-border)",
                  color: focusGuardEnabled ? "#FFAE00" : "var(--app-muted)",
                }}
              >
                {focusGuardEnabled ? (
                  <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={2} />
                ) : (
                  <ShieldOff className="h-4 w-4 shrink-0" strokeWidth={2} />
                )}
                <span>Focus Guard: {focusGuardEnabled ? "ON" : "OFF"}</span>
              </button>

              <div
                role="tooltip"
                className="pointer-events-none absolute right-0 top-full z-50 mt-2 hidden w-72 rounded-[18px] border-2 p-3 text-xs leading-relaxed group-hover:block group-focus-within:block"
                style={{
                  backgroundColor: "var(--app-card)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                Detects when you switch tabs and checks in via Urdu voice so you stay focused. Click to turn ON or OFF.
              </div>
            </div>

            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setIsModeMenuOpen((prev) => !prev)}
                aria-expanded={isModeMenuOpen}
                aria-haspopup="listbox"
                className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FF8000]"
                style={{
                  backgroundColor: "var(--app-card)",
                  borderColor: isModeMenuOpen ? "var(--app-accent)" : "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <span>Mode: {currentModeOption.label}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform ${
                    isModeMenuOpen ? "rotate-180" : ""
                  }`}
                  strokeWidth={2}
                />
              </button>

              {isModeMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Accessibility Modes"
                  className="absolute right-0 z-50 mt-2 w-72 rounded-[20px] border-2 p-1.5"
                  style={{
                    backgroundColor: "var(--app-card)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  {MODE_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const active = mode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="option"
                        title={option.description}
                        aria-selected={active}
                        onClick={() => {
                          setIsModeMenuOpen(false);
                          void setMode(option.id);
                        }}
                        className="group flex w-full flex-col rounded-[14px] px-3 py-2 text-left transition"
                        style={{
                          backgroundColor: active ? "#FFAE00" : "transparent",
                          color: active ? "#101010" : "var(--app-text)",
                        }}
                      >
                        <span className="flex w-full items-center justify-between gap-2 whitespace-nowrap text-sm font-medium">
                          <span className="flex items-center gap-2">
                            <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
                            <span>{option.label}</span>
                          </span>
                          {active && <Check className="h-4 w-4 shrink-0" strokeWidth={2} />}
                        </span>
                        <span
                          className="mt-1 hidden text-xs leading-snug group-hover:block group-focus-visible:block"
                          style={{
                            color: active ? "#101010" : "var(--app-muted)",
                          }}
                        >
                          {option.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {student && (
              isGuestUser ? (
                <div
                  className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium text-[#FFAE00]"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>Guest Mode</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(true)}
                  title="View & Edit Profile"
                  aria-label="Profile"
                  className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FF8000]"
                  style={{
                    backgroundColor: "var(--app-card)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <GraduationCap className="h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>Profile</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FF8000]"
              style={{
                backgroundColor: "var(--app-card)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              <LogOut className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </header>

      {isProfileModalOpen && student && !isGuestUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Learner Profile"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-xl rounded-[25px]">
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
