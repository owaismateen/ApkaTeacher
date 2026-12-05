"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookMarked,
  Loader2,
  Pencil,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { enterAsGuest } from "@/lib/auth/guest";
import { saveLocalStudentProfile } from "@/lib/auth/student-id";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";
import type { StudentProfile } from "@/types";

interface OnboardingCardProps {
  editingStudent?: StudentProfile | null;
  onClose?: () => void;
}

interface StoredMeta {
  role?: string;
  gradeLevel?: string;
  primarySubject?: string;
  studyGoal?: string;
}

function readStoredMeta(student?: StudentProfile | null): {
  role: string;
  gradeLevel: string;
  primarySubject: string;
  studyGoal: string;
} {
  let meta: StoredMeta = {};
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("aapka_teacher_onboarding_meta");
      if (raw) {
        meta = JSON.parse(raw) as StoredMeta;
      }
    } catch {
    }
  }

  const boardParts = (student?.board || "")
    .split("•")
    .map((p) => p.trim())
    .filter((p) => p && p.toLowerCase() !== "general");

  const resolvedGrade =
    meta.gradeLevel ||
    (student?.grade && student.grade !== "General" ? student.grade : "");

  return {
    role: meta.role || "Student",
    gradeLevel: resolvedGrade,
    primarySubject: meta.primarySubject || boardParts[0] || "",
    studyGoal: meta.studyGoal || boardParts[1] || "",
  };
}

export function OnboardingCard({
  editingStudent,
  onClose,
}: OnboardingCardProps) {
  const { mode, setStudent, announce, speakText } = useAccessibility();

  const isEditing = Boolean(editingStudent?.id);
  const initialMeta = readStoredMeta(editingStudent);

  const [isEditMode, setIsEditMode] = useState(!isEditing);
  const [name, setName] = useState(editingStudent?.name ?? "");
  const [role, setRole] = useState(initialMeta.role);
  const [studying, setStudying] = useState(initialMeta.gradeLevel);
  const [primarySubject, setPrimarySubject] = useState(
    initialMeta.primarySubject
  );
  const [studyGoal, setStudyGoal] = useState(initialMeta.studyGoal);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function hydrateFromAuthUser() {
      if (!isEditing) return;
      const supabase = getBrowserSupabase();
      if (!supabase) return;
      try {
        const { data } = await supabase.auth.getUser();
        const md = data.user?.user_metadata as Record<string, string> | undefined;
        if (!md || !mounted) return;
        if (md.full_name) setName((prev) => prev || md.full_name);
        if (md.role) setRole(md.role);
        if (md.grade_level) setStudying((prev) => prev || md.grade_level);
        if (md.primary_subject)
          setPrimarySubject((prev) => prev || md.primary_subject);
        if (md.study_goal) setStudyGoal((prev) => prev || md.study_goal);
      } catch {
      }
    }
    void hydrateFromAuthUser();
    return () => {
      mounted = false;
    };
  }, [isEditing]);

  const isLowVision = mode === "low-vision";
  const isVoice = mode === "voice";

  const handleCancelEdit = () => {
    const latestMeta = readStoredMeta(editingStudent);
    setName(editingStudent?.name ?? "");
    setRole(latestMeta.role);
    setStudying(latestMeta.gradeLevel);
    setPrimarySubject(latestMeta.primarySubject);
    setStudyGoal(latestMeta.studyGoal);
    setError(null);
    setIsEditMode(false);
  };

  const handleSkipAsGuest = () => {
    const guestId = enterAsGuest();
    const guestProfile = saveLocalStudentProfile({
      id: guestId,
      name: "Student",
      grade: "Student",
      board: "General",
      accessibility_mode: mode,
    });
    if (typeof window !== "undefined") {
      localStorage.setItem(
        "aapka_teacher_onboarding_meta",
        JSON.stringify({
          role: "Student",
          gradeLevel: "Student",
          primarySubject: "",
          studyGoal: "",
        })
      );
    }
    setStudent(guestProfile);
    announce("Entered guest mode as Student.");
    onClose?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Please enter your full name to continue.");
      return;
    }

    const safeStudyLevel = studying.trim() || role.trim() || "General";
    const focusParts = [primarySubject.trim(), studyGoal.trim()].filter(Boolean);
    const safeExamFocus =
      focusParts.length > 0 ? focusParts.join(" • ") : role.trim() || "General";

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing && editingStudent ? { id: editingStudent.id } : {}),
          name: trimmedName,
          studyLevel: safeStudyLevel,
          grade: safeStudyLevel,
          examFocus: safeExamFocus,
          board: safeExamFocus,
          accessibility_mode: mode,
        }),
      });

      const data = (await res.json()) as {
        student?: StudentProfile;
        error?: string;
      };

      if (!res.ok || !data.student) {
        throw new Error(data.error || "Unable to save learner profile.");
      }

      if (typeof window !== "undefined") {
        localStorage.setItem(
          "aapka_teacher_onboarding_meta",
          JSON.stringify({
            role: role.trim() || "Student",
            gradeLevel: safeStudyLevel,
            primarySubject: primarySubject.trim(),
            studyGoal: studyGoal.trim(),
          })
        );
      }

      const supabase = getBrowserSupabase();
      if (supabase) {
        try {
          await supabase.auth.updateUser({
            data: {
              full_name: trimmedName,
              role: role.trim() || "Student",
              grade_level: safeStudyLevel,
              primary_subject: primarySubject.trim(),
              study_goal: studyGoal.trim(),
              student_id: data.student.id,
            },
          });
        } catch {
        }
      }

      setStudent(data.student);
      announce(
        isEditing
          ? `Updated profile for ${data.student.name}.`
          : `Welcome ${data.student.name}. Ready to study.`
      );
      if (isVoice) {
        void speakText(
          isEditing
            ? `${data.student.name}، آپ کی پروفائل اپ ڈیٹ ہو گئی ہے۔`
            : `خوش آمدید ${data.student.name}۔ اب آپ اپنی کتاب یا نوٹس اسکین کر سکتے ہیں یا اردو وائیوا شروع کر سکتے ہیں۔`,
          "ur"
        );
      }

      if (isEditing) {
        setIsEditMode(false);
      } else {
        onClose?.();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Connection error. Please verify Supabase setup."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const levelAndSubjectDisplay = [studying, primarySubject]
    .filter((v) => v && v.toLowerCase() !== "general")
    .join(" · ");

  return (
    <section className={isEditing ? "w-full" : "mx-auto mt-4 max-w-xl"}>
      <div
        className="rounded-[25px] border-2 p-5 sm:p-7"
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
          color: "var(--app-text)",
        }}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#FFAE00]"
              style={{
                backgroundColor: "var(--app-card-elevated)",
              }}
            >
              <BookMarked
                className="h-5 w-5 text-[#FFAE00]"
                strokeWidth={2}
              />
            </div>
            <div>
              <span
                className="inline-flex items-center gap-1 rounded-[25px] border-2 px-2.5 py-0.5 text-xs font-semibold text-[#FF8000]"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <Sparkles className="h-3 w-3" strokeWidth={2} />
                {isEditing
                  ? isEditMode
                    ? "Edit Learner Profile"
                    : "Learner Profile"
                  : "AI Study Tutor"}
              </span>
              <h1
                className="mt-1.5 font-['Poppins'] text-xl font-bold tracking-tight sm:text-2xl"
                style={{ color: "var(--app-text)" }}
              >
                {isEditing
                  ? isEditMode
                    ? "Edit Profile"
                    : name || "Your Profile"
                  : "Assalam-o-Alaikum! Personalize Aapka Teacher"}
              </h1>
              <p className="mt-1 text-sm" style={{ color: "var(--app-muted)" }}>
                {isEditing
                  ? isEditMode
                    ? "Update your details below and save your changes."
                    : "Review your study preferences and learning goals."
                  : "Personalized AI study tutor with natural Urdu voice and instant concept mastery."}
              </p>
            </div>
          </div>

          {isEditing && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile modal"
              className="rounded-[14px] border-2 p-2 transition hover:border-[#FF8000]"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          )}
        </div>

        {isEditing && !isEditMode ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div
                className="rounded-[20px] border-2 p-4"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <span
                  className="block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Full Name
                </span>
                <p
                  className="mt-1 text-base font-bold"
                  style={{ color: "var(--app-text)" }}
                >
                  {name || "Not specified"}
                </p>
              </div>

              <div
                className="rounded-[20px] border-2 p-4"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <span
                  className="block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Role
                </span>
                <p
                  className="mt-1 text-base font-bold"
                  style={{ color: "var(--app-text)" }}
                >
                  {role || "Student"}
                </p>
              </div>

              <div
                className="rounded-[20px] border-2 p-4"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <span
                  className="block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Study Level / Subject
                </span>
                <p
                  className="mt-1 text-base font-bold"
                  style={{ color: "var(--app-text)" }}
                >
                  {levelAndSubjectDisplay || "General"}
                </p>
              </div>

              <div
                className="rounded-[20px] border-2 p-4"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <span
                  className="block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Study Goal
                </span>
                <p
                  className="mt-1 text-base font-bold"
                  style={{ color: "var(--app-text)" }}
                >
                  {studyGoal || "Concept Clarity"}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsEditMode(true)}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-6 py-3 text-sm font-bold text-[#101010] transition hover:bg-[#FF8000] sm:text-base"
              >
                <Pencil className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Edit Profile</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 w-full">
                <label
                  htmlFor="learner-full-name"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Full Name
                </label>
                <input
                  id="learner-full-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ayesha Khan or Hamza Ali"
                  autoComplete="name"
                  required
                  className={`w-full rounded-[25px] border-2 px-4 py-2.5 text-sm outline-none transition focus:border-[#FFAE00] sm:text-base ${
                    isLowVision ? "min-h-[54px] text-lg" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                />
              </div>

              <div className="min-w-0 w-full">
                <label
                  htmlFor="learner-role"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Role
                </label>
                <input
                  id="learner-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g. School Student, University Student"
                  className={`w-full rounded-[25px] border-2 px-4 py-2.5 text-sm outline-none transition focus:border-[#FFAE00] sm:text-base ${
                    isLowVision ? "min-h-[54px] text-lg" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                />
              </div>

              <div className="min-w-0 w-full">
                <label
                  htmlFor="learner-studying"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Study Level / Grade
                </label>
                <input
                  id="learner-studying"
                  type="text"
                  value={studying}
                  onChange={(e) => setStudying(e.target.value)}
                  placeholder="e.g. Class 10, Inter, BSCS"
                  className={`w-full rounded-[25px] border-2 px-4 py-2.5 text-sm outline-none transition focus:border-[#FFAE00] sm:text-base ${
                    isLowVision ? "min-h-[54px] text-lg" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                />
              </div>

              <div className="min-w-0 w-full">
                <label
                  htmlFor="learner-subject"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Primary Subject
                </label>
                <input
                  id="learner-subject"
                  type="text"
                  value={primarySubject}
                  onChange={(e) => setPrimarySubject(e.target.value)}
                  placeholder="e.g. Physics, Computer Science"
                  className={`w-full rounded-[25px] border-2 px-4 py-2.5 text-sm outline-none transition focus:border-[#FFAE00] sm:text-base ${
                    isLowVision ? "min-h-[54px] text-lg" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="learner-goal"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--app-muted)" }}
              >
                Study Goal
              </label>
              <input
                id="learner-goal"
                type="text"
                value={studyGoal}
                onChange={(e) => setStudyGoal(e.target.value)}
                placeholder="e.g. Board Exams, Concept Clarity, Viva Prep"
                className={`w-full rounded-[25px] border-2 px-4 py-2.5 text-sm outline-none transition focus:border-[#FFAE00] sm:text-base ${
                  isLowVision ? "min-h-[54px] text-lg" : ""
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[25px] border-2 border-red-500 bg-red-500/10 px-4 py-3 text-sm text-red-400"
              >
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              {isEditing && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center whitespace-nowrap rounded-[25px] border-2 px-5 py-3 text-sm font-semibold transition hover:border-[#FF8000] disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  Cancel
                </button>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-6 py-3 text-sm font-bold text-[#101010] transition hover:bg-[#FF8000] disabled:opacity-60 sm:text-base ${
                  isLowVision || isVoice ? "min-h-[56px] text-lg" : ""
                } ${!isEditing ? "w-full" : ""}`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {isEditing
                        ? "Save Changes"
                        : "Start Learning with Aapka Teacher"}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
                  </>
                )}
              </button>
            </div>

            {!isEditing && (
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={handleSkipAsGuest}
                  disabled={isSubmitting}
                  className="inline-flex h-10 w-full items-center justify-center whitespace-nowrap rounded-[25px] border-2 px-5 text-sm font-medium transition hover:border-[#FFAE00] disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  Skip &amp; Continue as Guest
                </button>

                <p
                  className="flex items-center justify-center gap-1.5 text-center text-xs"
                  style={{ color: "var(--app-muted)" }}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#FFAE00]" strokeWidth={2} />
                  <span>
                    Tailored Urdu &amp; English explanations saved automatically
                  </span>
                </p>
              </div>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
