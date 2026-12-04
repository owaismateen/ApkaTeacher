"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthCard } from "@/components/auth/AuthCard";

function AuthContent() {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode");
  const typeParam = searchParams.get("type");
  const mode =
    modeParam === "recovery" || typeParam === "recovery"
      ? "recovery"
      : modeParam === "register"
        ? "register"
        : "login";
  return <AuthCard initialMode={mode} />;
}

export default function AuthPage() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center overflow-x-hidden bg-[#101010] p-4">
      <Suspense
        fallback={
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#363636] border-t-[#FFAE00]" />
        }
      >
        <AuthContent />
      </Suspense>
    </div>
  );
}
