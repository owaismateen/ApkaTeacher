"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn, AlertCircle, CheckCircle2, Mail, ArrowLeft } from "lucide-react";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";
import { clearGuest } from "@/lib/auth/guest";
import { formatAuthError } from "@/lib/auth/error-messages";
import { saveLocalStudentProfile } from "@/lib/auth/student-id";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);

  useEffect(() => {
    if (resetCooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setResetCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = getBrowserSupabase();
      if (!supabase) {
        throw new Error("Authentication service is currently offline. You can continue as a Guest above.");
      }

      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        throw new Error(authError.message);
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

      router.push("/app");
    } catch (err) {
      setError(formatAuthError(err, "Failed to log in"));
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSent(false);
    setResetLoading(true);

    try {
      const supabase = getBrowserSupabase();
      if (!supabase) {
        throw new Error("Authentication service is currently offline.");
      }

      const cleanEmail = resetEmail.trim();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        {
          redirectTo: `${window.location.origin}/auth`,
        }
      );

      if (resetErr) {
        throw new Error(resetErr.message);
      }

      setResetSent(true);
      setResetCooldown(60);
    } catch (err) {
      setResetError(formatAuthError(err, "Failed to send password reset link."));
    } finally {
      setResetLoading(false);
    }
  };

  if (resetMode) {
    return (
      <form onSubmit={handleResetSubmit} className="flex flex-col gap-4">
        <div className="rounded-[20px] border-2 border-[#363636] bg-[#101010] p-3.5">
          <p className="text-xs font-semibold text-[#FFAE00]">
            Reset Your Password
          </p>
          <p className="mt-1 text-xs text-[#A0A0A0]">
            Enter your account email and we will send you a secure reset link.
          </p>
        </div>

        {resetError && (
          <div className="flex items-center gap-2 rounded-[25px] border-2 border-red-500/50 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={2} />
            <span>{resetError}</span>
          </div>
        )}

        {resetSent && (
          <div className="flex items-center gap-2 rounded-[25px] border-2 border-emerald-500/50 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={2} />
            <span>
              Password reset link sent! Check your email inbox or spam folder.
            </span>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="reset-email"
            className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]"
          >
            Email Address
          </label>
          <input
            id="reset-email"
            type="email"
            required
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            placeholder="student@example.com"
            className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-3 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
          />
        </div>

        <button
          type="submit"
          disabled={resetLoading || resetCooldown > 0}
          className="mt-1 flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:border-[#FF8000] hover:bg-[#FF8000] disabled:opacity-60 sm:px-6 sm:py-3 sm:text-base"
        >
          <Mail className="h-4 w-4" strokeWidth={2} />
          <span>
            {resetLoading
              ? "Sending..."
              : resetCooldown > 0
                ? `Resend available in ${resetCooldown}s`
                : "Send Reset Link"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setResetMode(false);
            setResetError(null);
            setResetSent(false);
          }}
          className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#FF8000]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          <span>Back to Log In</span>
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && (
        <div className="flex items-center gap-2 rounded-[25px] border-2 border-red-500/50 bg-red-950/30 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={2} />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]">
          Email Address
        </label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="student@example.com"
          className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-3 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium uppercase tracking-wider text-[#A0A0A0]">
          Password
        </label>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-3 text-sm text-white placeholder-[#606060] outline-none transition-colors focus:border-[#FFAE00]"
        />
        <div className="mt-0.5 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setResetEmail(email);
              setResetError(null);
              setResetSent(false);
              setResetMode(true);
            }}
            className="text-xs font-semibold text-[#FFAE00] transition-colors hover:text-[#FF8000]"
          >
            Forgot password?
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-2 flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:border-[#FF8000] hover:bg-[#FF8000] disabled:opacity-60 sm:px-6 sm:py-3 sm:text-base"
      >
        <LogIn className="h-4 w-4" strokeWidth={2} />
        <span>{loading ? "Signing In..." : "Log In"}</span>
      </button>
    </form>
  );
}
