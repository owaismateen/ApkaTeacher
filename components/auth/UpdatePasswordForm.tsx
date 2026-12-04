"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound } from "lucide-react";
import { clearGuest } from "@/lib/auth/guest";
import { formatAuthError } from "@/lib/auth/error-messages";
import { getPasswordStrength } from "@/lib/auth/password-strength";
import { saveLocalStudentProfile } from "@/lib/auth/student-id";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";

interface UpdatePasswordFormProps {
  initialUrlError?: string | null;
  onBackToLogin: () => void;
}

export function UpdatePasswordForm({
  initialUrlError = null,
  onBackToLogin,
}: UpdatePasswordFormProps) {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(initialUrlError);
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState(false);

  const strength = getPasswordStrength(newPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const supabase = getBrowserSupabase();
      if (!supabase) {
        throw new Error("Authentication service is currently offline.");
      }

      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        throw new Error(
          "This password reset link is invalid or has expired. Please request a new reset link."
        );
      }

      const { data, error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateErr) {
        throw new Error(updateErr.message);
      }

      clearGuest();
      const studentId = data.user?.user_metadata?.student_id || data.user?.id;
      if (studentId) {
        const meta = data.user?.user_metadata || {};
        const focus = [meta.primary_subject, meta.study_goal]
          .filter(Boolean)
          .join(" • ");
        saveLocalStudentProfile({
          id: studentId,
          name: meta.full_name || "Student",
          grade: meta.grade_level || "General",
          board: focus || "General",
        });
      }

      setUpdated(true);
      window.setTimeout(() => {
        router.push("/app");
      }, 1200);
    } catch (err) {
      setError(formatAuthError(err, "Failed to update password."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="rounded-[20px] border-2 border-[#363636] bg-[#101010] p-3.5">
        <p className="text-xs font-semibold text-[#FFAE00]">
          Set Your New Password
        </p>
        <p className="mt-1 text-xs text-[#A0A0A0]">
          Choose a strong new password for your Aapka Teacher account.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-[25px] border-2 border-red-500/50 bg-red-950/30 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={2} />
          <span>{error}</span>
        </div>
      )}

      {updated && (
        <div className="flex items-center gap-2 rounded-[25px] border-2 border-emerald-500/50 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={2} />
          <span>
            Password updated! Opening your study workspace...
          </span>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="new-password"
          className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
        >
          New Password (min 8 characters)
        </label>
        <input
          id="new-password"
          type="password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="••••••••"
          className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-3 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
        />
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="text-xs text-[#A0A0A0]">
            Use 8+ chars with letters, numbers &amp; a symbol
          </span>
          {newPassword.length > 0 && (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${strength.badgeStyle}`}
            >
              {strength.label}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="confirm-new-password"
          className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
        >
          Confirm New Password
        </label>
        <input
          id="confirm-new-password"
          type="password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="••••••••"
          className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-3 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
        />
      </div>

      <button
        type="submit"
        disabled={loading || updated}
        className="mt-1 flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:border-[#FF8000] hover:bg-[#FF8000] disabled:opacity-60 sm:px-6 sm:py-3 sm:text-base"
      >
        <KeyRound className="h-4 w-4" strokeWidth={2} />
        <span>{loading ? "Updating..." : "Update Password"}</span>
      </button>

      <button
        type="button"
        onClick={onBackToLogin}
        className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#FF8000]"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2} />
        <span>Back to Log In</span>
      </button>
    </form>
  );
}
