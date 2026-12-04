"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, ArrowRight, ShieldCheck } from "lucide-react";
import { enterAsGuest } from "@/lib/auth/guest";
import { useIsLoggedIn } from "@/lib/auth/use-logged-in";

export function FinalCta() {
  const router = useRouter();
  const isLoggedIn = useIsLoggedIn();

  const handleTryDemo = () => {
    enterAsGuest();
    router.push("/app");
  };

  return (
    <section className="py-8 sm:py-12">
      <div className="flex flex-col items-center rounded-[25px] border-2 border-[#363636] bg-[#161616] px-6 py-12 text-center transition-colors hover:border-[#FF8000] sm:px-12 sm:py-16">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-[#363636] bg-[#101010] px-3.5 py-1 text-xs font-semibold text-[#FFAE00]">
          <ShieldCheck className="h-4 w-4" strokeWidth={2} />
          <span>Zero Setup Required</span>
        </div>

        <h2 className="font-['Poppins'] text-3xl font-bold tracking-tight text-white sm:text-4xl md:text-5xl">
          Start Learning Today
        </h2>

        <p className="mt-4 max-w-xl text-base text-[#A0A0A0] sm:text-lg">
          Join students mastering Pakistani curriculum subjects through interactive voice explanations and instant work diagnostics.
        </p>

        {isLoggedIn ? (
          <div className="mt-8">
            <Link
              href="/app"
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-6 py-3 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF8000] sm:text-base"
            >
              <span>Start Learning</span>
              <ArrowRight className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" strokeWidth={2} />
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-row sm:items-center sm:gap-3">
            <button
              type="button"
              onClick={handleTryDemo}
              className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF8000] sm:px-6 sm:py-3 sm:text-base"
            >
              <Sparkles className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" strokeWidth={2} />
              <span>Try Instant Demo</span>
            </button>
            <Link
              href="/auth?mode=register"
              className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 border-[#363636] bg-[#101010] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#FFAE00] hover:text-[#FFAE00] sm:px-6 sm:py-3 sm:text-base"
            >
              <span>Create Account</span>
              <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
            </Link>
          </div>
        )}

        <p className="mt-4 text-xs text-[#707070]">
          No credit card or phone number required. Works directly in your browser.
        </p>
      </div>
    </section>
  );
}
