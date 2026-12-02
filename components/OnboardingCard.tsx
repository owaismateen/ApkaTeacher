"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  BookMarked,
  ChevronDown,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import type { ExamFocus, StudentProfile, StudyLevel } from "@/types";

export const STUDY_LEVEL_OPTIONS: StudyLevel[] = [
  "University (BS / MS)",
  "College / Inter (Class 11-12)",
  "School / Matric (Class 9-10)",
  "Entry Tests (MDCAT / ECAT / NET / CSS / IELTS)",
  "Self-Study / Independent Learner",
];

export const EXAM_FOCUS_OPTIONS: ExamFocus[] = [
  "Concept Mastery and Deep Understanding",
  "University Exams and Assignments",
  "Entry Test Prep (MCQs and Speed Concepts)",
  "Pakistani Boards (BISE / FBISE)",
  "O / A Levels",
];

interface OnboardingCardProps {
  editingStudent?: StudentProfile | null;
  onClose?: () => void;
}

export function OnboardingCard({
  editingStudent,
  onClose,
}: OnboardingCardProps) {
  const { mode, setStudent, resetStudent, announce, speakText } =
    useAccessibility();

  const isEditing = Boolean(editingStudent?.id);

  const [name, setName] = useState(editingStudent?.name ?? "");
  const [studyLevel, setStudyLevel] = useState<string>(
    editingStudent?.grade && STUDY_LEVEL_OPTIONS.includes(editingStudent.grade as StudyLevel)
      ? editingStudent.grade
      : editingStudent?.grade || "University (BS / MS)"
  );
  const [examFocus, setExamFocus] = useState<string>(
    editingStudent?.board && EXAM_FOCUS_OPTIONS.includes(editingStudent.board as ExamFocus)
      ? editingStudent.board
      : editingStudent?.board || "Concept Mastery and Deep Understanding"
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLowVision = mode === "low-vision";
  const isVoice = mode === "voice";

  const resolvedLevelOptions = STUDY_LEVEL_OPTIONS.includes(
    studyLevel as StudyLevel
  )
    ? STUDY_LEVEL_OPTIONS
    : [studyLevel, ...STUDY_LEVEL_OPTIONS];

  const resolvedFocusOptions = EXAM_FOCUS_OPTIONS.includes(
    examFocus as ExamFocus
  )
    ? EXAM_FOCUS_OPTIONS
    : [examFocus, ...EXAM_FOCUS_OPTIONS];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Please enter your full name to begin.");
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing && editingStudent ? { id: editingStudent.id } : {}),
          name: trimmedName,
          studyLevel,
          examFocus,
          grade: studyLevel,
          board: examFocus,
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

      setStudent(data.student);
      announce(
        isEditing
          ? `Updated profile for ${data.student.name}: ${studyLevel}, ${examFocus}.`
          : `Welcome ${data.student.name}. Ready for ${studyLevel}.`
      );
      if (isVoice) {
        void speakText(
          isEditing
            ? `${data.student.name}، آپ کی پروفائل اپ ڈیٹ ہو گئی ہے۔`
            : `خوش آمدید ${data.student.name}۔ اب آپ اپنی کتاب، نوٹس یا پی ڈی ایف سلائیڈز اسکین کر سکتے ہیں یا اردو وائیوا شروع کر سکتے ہیں۔`,
          "ur"
        );
      }
      onClose?.();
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

  const handleSwitchProfile = () => {
    resetStudent();
    onClose?.();
  };

  return (
    <section className={isEditing ? "w-full" : "mx-auto mt-4 max-w-xl"}>
      <div
        className={`rounded-2xl p-5 sm:p-7 ${
          isLowVision ? "border-4 border-[#FACC15]" : "border"
        }`}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-accent)",
              }}
            >
              <BookMarked
                className="h-5 w-5"
                style={{ color: "var(--app-accent)" }}
              />
            </div>
            <div>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  color: "var(--app-accent-secondary)",
                }}
              >
                <Sparkles className="h-3 w-3" />
                {isEditing ? "Update Learner Profile" : "Universal AI Study Tutor"}
              </span>
              <h1 className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">
                {isEditing
                  ? "Edit Study Level & Focus"
                  : "Assalam-o-Alaikum! Let's personalize Aapka Teacher"}
              </h1>
              <p
                className="mt-1 text-sm"
                style={{ color: "var(--app-muted)" }}
              >
                {isEditing
                  ? "Adjust your study level or learning goal anytime without losing your progress."
                  : "Built for School, College, University (BS/MS), Entry Tests, and Self-Learners — with natural Urdu voice & instant concept mastery."}
              </p>
            </div>
          </div>

          {isEditing && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile editor"
              className="rounded-lg border p-2"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="learner-full-name"
              className="mb-1.5 block text-sm font-semibold"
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
              className={`w-full rounded-xl px-4 py-3 text-base outline-none transition ${
                isLowVision ? "border-2 border-[#FACC15] min-h-[56px] text-xl" : "border"
              }`}
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            />
          </div>

          <div>
            <label
              htmlFor="learner-study-level"
              className="mb-1.5 block text-sm font-semibold"
            >
              Study Level
            </label>
            <div className="relative">
              <select
                id="learner-study-level"
                value={studyLevel}
                onChange={(e) => setStudyLevel(e.target.value)}
                className={`w-full appearance-none rounded-xl px-4 py-3 pr-10 text-sm font-medium outline-none transition sm:text-base ${
                  isLowVision
                    ? "border-2 border-[#FACC15] min-h-[56px] text-xl"
                    : "border"
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                {resolvedLevelOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: "var(--app-muted)" }}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="learner-exam-focus"
              className="mb-1.5 block text-sm font-semibold"
            >
              Learning or Exam Focus
            </label>
            <div className="relative">
              <select
                id="learner-exam-focus"
                value={examFocus}
                onChange={(e) => setExamFocus(e.target.value)}
                className={`w-full appearance-none rounded-xl px-4 py-3 pr-10 text-sm font-medium outline-none transition sm:text-base ${
                  isLowVision
                    ? "border-2 border-[#FACC15] min-h-[56px] text-xl"
                    : "border"
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                {resolvedFocusOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: "var(--app-muted)" }}
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/60 bg-red-500/10 px-4 py-3 text-sm text-red-400"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-bold transition disabled:opacity-60 ${
                isLowVision || isVoice ? "min-h-[60px] text-lg" : ""
              }`}
              style={{
                backgroundColor: "var(--app-accent)",
                color: "#09090B",
              }}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>{isEditing ? "Saving..." : "Creating Profile..."}</span>
                </>
              ) : (
                <>
                  <span>
                    {isEditing
                      ? "Save Profile Changes"
                      : "Start Learning with Aapka Teacher"}
                  </span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>

            {isEditing && (
              <button
                type="button"
                onClick={handleSwitchProfile}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  isLowVision ? "min-h-[60px] border-2 text-base" : ""
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <RefreshCw className="h-4 w-4" />
                <span>New Learner</span>
              </button>
            )}
          </div>

          <p
            className="flex items-center justify-center gap-1.5 text-xs"
            style={{ color: "var(--app-muted)" }}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              No email required • Tailored Urdu & English explanations saved automatically
            </span>
          </p>
        </form>
      </div>
    </section>
  );
}
