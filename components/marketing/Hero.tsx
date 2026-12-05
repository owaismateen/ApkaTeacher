"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, ArrowRight, Volume2, Mic, Smartphone } from "lucide-react";
import { enterAsGuest } from "@/lib/auth/guest";
import { useIsLoggedIn } from "@/lib/auth/use-logged-in";
import { HeroPreviewCard } from "./HeroPreviewCard";

export function Hero() {
  const router = useRouter();
  const isLoggedIn = useIsLoggedIn();

  const handleTryDemo = () => {
    enterAsGuest();
    router.push("/app");
  };

  return (
    <section className="py-8 sm:py-12">
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="flex min-w-0 w-full flex-col items-start lg:col-span-7">
          <div className="mb-4 inline-flex max-w-full items-center gap-2 rounded-full border-2 border-[#363636] bg-[#161616] px-4 py-1.5 text-xs font-semibold text-[#FFAE00]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span className="truncate">Your Bilingual Urdu &amp; English AI Study Partner.</span>
          </div>

          <h1 className="font-['Poppins'] text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
            Turn Complex Topics Into{" "}
            <span className="text-[#FFAE00]">Easy Concepts</span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#A0A0A0] sm:text-lg">
            Scan textbook pages, upload slides, or type any topic to get clear Urdu &amp; English explanations, voice guidance, homework checks, and spoken viva practice.
          </p>

          {isLoggedIn ? (
            <div className="mt-8 w-full sm:w-auto">
              <Link
                href="/app"
                className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-6 py-3 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF8000] sm:w-auto sm:text-base"
              >
                <span>Start Learning</span>
                <ArrowRight className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" strokeWidth={2} />
              </Link>
            </div>
          ) : (
            <div className="mt-8 grid w-full grid-cols-1 gap-2.5 sm:flex sm:w-auto sm:flex-row sm:items-center sm:gap-3">
              <button
                type="button"
                onClick={handleTryDemo}
                className="flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF8000] sm:px-6 sm:py-3 sm:text-base"
              >
                <Sparkles className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" strokeWidth={2} />
                <span>Try Demo Now</span>
              </button>
              <Link
                href="/auth?mode=register"
                className="flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] border-2 border-[#363636] bg-[#161616] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#FFAE00] hover:text-[#FFAE00] sm:px-6 sm:py-3 sm:text-base"
              >
                <span>Create Account</span>
                <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
              </Link>
            </div>
          )}

          <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t-2 border-[#363636] pt-6">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#A0A0A0]">
              <Volume2 className="h-4 w-4 text-[#FFAE00]" strokeWidth={2} />
              <span>Voice Tutor</span>
            </div>
            <span className="hidden text-[#363636] sm:inline">•</span>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#A0A0A0]">
              <Mic className="h-4 w-4 text-[#FFAE00]" strokeWidth={2} />
              <span>Viva Practice</span>
            </div>
            <span className="hidden text-[#363636] sm:inline">•</span>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#A0A0A0]">
              <Smartphone className="h-4 w-4 text-[#FFAE00]" strokeWidth={2} />
              <span>Installable App (PWA)</span>
            </div>
          </div>
        </div>

        <div className="min-w-0 w-full lg:col-span-5">
          <HeroPreviewCard />
        </div>
      </div>
    </section>
  );
}
