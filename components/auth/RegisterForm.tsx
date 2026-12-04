"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  AlertCircle,
  ArrowRight,
  Sparkles,
  MailCheck,
  LogIn,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { clearGuest } from "@/lib/auth/guest";
import { formatAuthError } from "@/lib/auth/error-messages";
import { getPasswordStrength } from "@/lib/auth/password-strength";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";
import { ensureStudentId, saveLocalStudentProfile } from "@/lib/auth/student-id";
import type { StudentProfile } from "@/types";

const ROLE_OPTIONS = [
  "School Student",
  "College / University Student",
  "Self-Learner",
  "Exam Prep",
] as const;

type RegisterStep = "credentials" | "onboarding";

interface RegisterFormProps {
  onStepChange?: (step: RegisterStep) => void;
  onSwitchToLogin?: () => void;
}

export function RegisterForm({ onStepChange, onSwitchToLogin }: RegisterFormProps) {
  const router = useRouter();
  const { setStudent } = useAccessibility();

  const [step, setStep] = useState<RegisterStep>("credentials");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [registeredId, setRegisteredId] = useState<string>("");
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [duplicateEmail, setDuplicateEmail] = useState(false);

  const [role, setRole] = useState<string>("School Student");
  const [gradeLevel, setGradeLevel] = useState("");
  const [primarySubject, setPrimarySubject] = useState("");
  const [studyGoal, setStudyGoal] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const passwordStrength = getPasswordStrength(password);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDuplicateEmail(false);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setLoading(true);

    try {
      clearGuest();
      const cleanName = fullName.trim() || "Student";
      const studentId = ensureStudentId(cleanName);

      const supabase = getBrowserSupabase();
      if (supabase) {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: cleanName,
              student_id: studentId,
            },
          },
        });

        if (authError) {
          if (/already\s+registered|already\s+exists|duplicate/i.test(authError.message)) {
            setDuplicateEmail(true);
            setError("This email is already registered. Please Log In instead.");
            return;
          }
          throw new Error(authError.message);
        }

        if (
          data?.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setDuplicateEmail(true);
          setError("This email is already registered. Please Log In instead.");
          return;
        }

        saveLocalStudentProfile({
          id: studentId,
          name: cleanName,
          grade: "General",
          board: "General",
          accessibility_mode: "standard",
        });

        if (!data.session) {
          setRegisteredId(studentId);
          setShowVerifyModal(true);
          return;
        }
      } else {
        saveLocalStudentProfile({
          id: studentId,
          name: cleanName,
          grade: "General",
          board: "General",
          accessibility_mode: "standard",
        });
      }

      setRegisteredId(studentId);
      setStep("onboarding");
      onStepChange?.("onboarding");
    } catch (err) {
      setError(formatAuthError(err, "Failed to register"));
    } finally {
      setLoading(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const resolvedName = fullName.trim() || "Student";
    const resolvedGrade = gradeLevel.trim() || role;
    const focusParts = [primarySubject.trim(), studyGoal.trim()].filter(Boolean);
    const resolvedBoard =
      focusParts.length > 0 ? focusParts.join(" • ") : role;

    try {
      clearGuest();
      let finalProfile: StudentProfile = {
        id: registeredId || ensureStudentId(resolvedName),
        name: resolvedName,
        grade: resolvedGrade,
        board: resolvedBoard,
        accessibility_mode: "standard",
        created_at: new Date().toISOString(),
      };

      try {
        const res = await fetch("/api/students", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: finalProfile.id,
            name: resolvedName,
            studyLevel: resolvedGrade,
            grade: resolvedGrade,
            examFocus: resolvedBoard,
            board: resolvedBoard,
            accessibility_mode: "standard",
          }),
        });
        const json = (await res.json()) as { student?: StudentProfile };
        if (res.ok && json.student) {
          finalProfile = json.student;
        }
      } catch {
      }

      saveLocalStudentProfile(finalProfile);
      setStudent(finalProfile);

      if (typeof window !== "undefined") {
        localStorage.setItem(
          "aapka_teacher_onboarding_meta",
          JSON.stringify({
            role,
            gradeLevel: resolvedGrade,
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
              full_name: resolvedName,
              role,
              grade_level: resolvedGrade,
              primary_subject: primarySubject.trim(),
              study_goal: studyGoal.trim(),
              student_id: finalProfile.id,
            },
          });
        } catch {
        }
      }

      router.push("/app");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save study profile"
      );
    } finally {
      setLoading(false);
    }
  };

  if (step === "onboarding") {
    return (
      <form onSubmit={handleOnboardingSubmit} className="flex flex-col gap-4">
        <div className="rounded-[20px] border-2 border-[#363636] bg-[#101010] p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FFAE00]">
            <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span>Step 2 of 2 · Personalize Your AI Tutor</span>
          </div>
          <p className="mt-1 text-xs text-[#A0A0A0]">
            Tell Aapka Teacher what you study so explanations and quizzes fit your level.
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-[25px] border-2 border-red-500/50 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={2} />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]">
            Who are you?
          </label>
          <div className="grid grid-cols-2 gap-2">
            {ROLE_OPTIONS.map((option) => {
              const selected = role === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setRole(option)}
                  className={`rounded-[16px] border-2 px-3 py-2 text-xs font-semibold transition-colors ${
                    selected
                      ? "border-[#FFAE00] bg-[#FFAE00] text-[#101010]"
                      : "border-[#363636] bg-[#101010] text-white hover:border-[#FF8000]"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="onboarding-grade"
            className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
          >
            Grade / Study Level
          </label>
          <input
            id="onboarding-grade"
            type="text"
            required
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
            placeholder="e.g. Matric, Inter, BSCS"
            className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-2.5 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="onboarding-subject"
            className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
          >
            Primary Subject
          </label>
          <input
            id="onboarding-subject"
            type="text"
            required
            value={primarySubject}
            onChange={(e) => setPrimarySubject(e.target.value)}
            placeholder="e.g. Physics, Computer Science, Math"
            className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-2.5 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="onboarding-goal"
            className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
          >
            Study Goal
          </label>
          <input
            id="onboarding-goal"
            type="text"
            required
            value={studyGoal}
            onChange={(e) => setStudyGoal(e.target.value)}
            placeholder="e.g. Board Exams, Concept Clarity, Viva Prep"
            className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-2.5 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:border-[#FF8000] hover:bg-[#FF8000] disabled:opacity-60 sm:px-6 sm:py-3 sm:text-base"
        >
          <span>{loading ? "Saving Profile..." : "Finish Setup & Start"}</span>
          <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
        </button>
      </form>
    );
  }

  return (
    <>
      <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-4">
        {error && (
          <div className="flex flex-col gap-2.5 rounded-[22px] border-2 border-red-500/50 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={2} />
              <span>{error}</span>
            </div>
            {duplicateEmail && onSwitchToLogin && (
              <button
                type="button"
                onClick={onSwitchToLogin}
                className="inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-[20px] bg-[#FFAE00] px-3.5 py-1.5 text-xs font-bold text-[#101010] transition hover:bg-[#FF8000]"
              >
                <LogIn className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Switch to Log In</span>
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="register-fullname"
            className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
          >
            Full Name
          </label>
          <input
            id="register-fullname"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ahmad Ali"
            className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-3 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="register-email"
            className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
          >
            Email Address
          </label>
          <input
            id="register-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@example.com"
            className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-3 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="register-password"
            className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
          >
            Password (min 8 characters)
          </label>
          <input
            id="register-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-3 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-xs text-[#A0A0A0]">
              Use 8+ chars with letters, numbers &amp; a symbol
            </span>
            {password.length > 0 && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${passwordStrength.badgeStyle}`}
              >
                {passwordStrength.label}
              </span>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:border-[#FF8000] hover:bg-[#FF8000] disabled:opacity-60 sm:px-6 sm:py-3 sm:text-base"
        >
          <UserPlus className="h-4 w-4" strokeWidth={2} />
          <span>{loading ? "Creating Account..." : "Create Account"}</span>
        </button>
      </form>

      {showVerifyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Verify Your Email"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-md rounded-[25px] border-2 border-[#FFAE00] bg-[#161616] p-6 text-center sm:p-7">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#1A1A1A] text-[#FFAE00]">
              <MailCheck className="h-6 w-6" strokeWidth={2} />
            </div>
            <h3 className="font-['Poppins'] text-xl font-bold text-white">
              Verify Your Email
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#E5E7EB]">
              We sent a verification link to your email address. Please verify your email from your inbox (or spam folder), then log in to access your account.
            </p>
            <button
              type="button"
              onClick={() => {
                setShowVerifyModal(false);
                onSwitchToLogin?.();
              }}
              className="mt-6 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-5 py-3 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF8000] sm:text-base"
            >
              <LogIn className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Go to Log In</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
