"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { enterAsGuest } from "@/lib/auth/guest";

interface GuestButtonProps {
  className?: string;
}

export function GuestButton({ className = "" }: GuestButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleGuest = () => {
    try {
      setLoading(true);
      enterAsGuest();
      router.push("/app");
    } catch {
      router.push("/app");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleGuest}
      disabled={loading}
      className={`flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF8000] disabled:opacity-60 sm:px-6 sm:py-3 sm:text-base ${className}`}
    >
      <Sparkles className="h-5 w-5" strokeWidth={2} />
      <span>{loading ? "Opening Demo..." : "Continue as Guest / Try Demo"}</span>
    </button>
  );
}
