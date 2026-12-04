"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { GuestButton } from "./GuestButton";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";
import { UpdatePasswordForm } from "./UpdatePasswordForm";

interface AuthCardProps {
  initialMode?: "login" | "register" | "recovery";
}

export function AuthCard({ initialMode = "login" }: AuthCardProps) {
  const [mode, setMode] = useState<"login" | "register">(
    initialMode === "register" ? "register" : "login"
  );
  const [isRecoveryMode, setIsRecoveryMode] = useState(
    initialMode === "recovery"
  );
  const [recoveryUrlError, setRecoveryUrlError] = useState<string | null>(null);
  const [registerStep, setRegisterStep] = useState<"credentials" | "onboarding">(
    "credentials"
  );

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const hash = window.location.hash || "";
    const search = window.location.search || "";
    const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
    const searchParams = new URLSearchParams(search);

    if (
      hashParams.get("type") === "recovery" ||
      searchParams.get("type") === "recovery" ||
      searchParams.get("mode") === "recovery"
    ) {
      setIsRecoveryMode(true);
    }

    const errDesc =
      hashParams.get("error_description") ||
      searchParams.get("error_description");
    if (errDesc && (hashParams.get("error") || searchParams.get("error"))) {
      setRecoveryUrlError(errDesc);
      setIsRecoveryMode(true);
    }

    const supabase = getBrowserSupabase();
    if (!supabase) {
      return;
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryUrlError(null);
        setIsRecoveryMode(true);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const isOnboardingStep = mode === "register" && registerStep === "onboarding";
  const hideModeTabs = isRecoveryMode || isOnboardingStep;

  return (
    <div className="w-full max-w-[440px] rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 sm:p-8">
      <div className="mb-6 flex flex-col items-center text-center">
        <Link href="/" className="mb-3">
          <BrandLogo size="md" />
        </Link>
        <p className="text-sm text-[#A0A0A0]">
          {isRecoveryMode
            ? "Reset your password to regain access to your account."
            : isOnboardingStep
              ? "Set your study focus before entering the workspace."
              : "Your Bilingual Urdu & English AI Study Partner."}
        </p>
      </div>

      <div className="flex flex-col gap-5">
        {!hideModeTabs && (
          <>
            <GuestButton />

            <div className="relative flex items-center justify-center">
              <div className="w-full border-t-2 border-[#363636]" />
              <span className="absolute bg-[#161616] px-3 text-xs font-semibold uppercase tracking-wider text-[#707070]">
                Or continue with account
              </span>
            </div>

            <div className="grid grid-cols-2 rounded-[25px] border-2 border-[#363636] bg-[#101010] p-1">
              <button
                type="button"
                onClick={() => {
                  setRegisterStep("credentials");
                  setMode("login");
                }}
                className={`whitespace-nowrap rounded-[20px] px-4 py-2 text-sm font-semibold transition-colors ${
                  mode === "login"
                    ? "bg-[#FFAE00] text-[#101010]"
                    : "text-[#A0A0A0] hover:text-white"
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`whitespace-nowrap rounded-[20px] px-4 py-2 text-sm font-semibold transition-colors ${
                  mode === "register"
                    ? "bg-[#FFAE00] text-[#101010]"
                    : "text-[#A0A0A0] hover:text-white"
                }`}
              >
                Register
              </button>
            </div>
          </>
        )}

        {isRecoveryMode ? (
          <UpdatePasswordForm
            initialUrlError={recoveryUrlError}
            onBackToLogin={() => {
              setIsRecoveryMode(false);
              setRecoveryUrlError(null);
              setMode("login");
              if (typeof window !== "undefined") {
                window.history.replaceState(null, "", "/auth");
              }
            }}
          />
        ) : mode === "login" ? (
          <LoginForm />
        ) : (
          <RegisterForm
            onStepChange={setRegisterStep}
            onSwitchToLogin={() => {
              setRegisterStep("credentials");
              setMode("login");
            }}
          />
        )}
      </div>

      <div className="mt-6 border-t-2 border-[#363636] pt-4 text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A0A0A0] transition-colors hover:text-[#FFAE00]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Back to main site</span>
        </Link>
      </div>
    </div>
  );
}
