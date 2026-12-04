"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, X, Sparkles, ArrowRight } from "lucide-react";
import { enterAsGuest } from "@/lib/auth/guest";
import { useIsLoggedIn } from "@/lib/auth/use-logged-in";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function Navbar() {
  const router = useRouter();
  const isLoggedIn = useIsLoggedIn();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleTryDemo = () => {
    enterAsGuest();
    router.push("/app");
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b-2 border-[#363636] bg-[#101010]">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="shrink-0">
          <BrandLogo size="sm" />
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          <a
            href="#features"
            className="whitespace-nowrap text-sm font-medium text-[#A0A0A0] transition-colors hover:text-white"
          >
            Features
          </a>
          <a
            href="#how-it-works"
            className="whitespace-nowrap text-sm font-medium text-[#A0A0A0] transition-colors hover:text-white"
          >
            How It Works
          </a>
          <a
            href="#accessibility"
            className="whitespace-nowrap text-sm font-medium text-[#A0A0A0] transition-colors hover:text-white"
          >
            Accessibility
          </a>
        </nav>

        <div className="hidden flex-nowrap items-center gap-3 md:flex">
          {isLoggedIn ? (
            <Link
              href="/app"
              className="flex items-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-5 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF8000]"
            >
              <span>Start Learning</span>
              <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
            </Link>
          ) : (
            <>
              <Link
                href="/auth?mode=login"
                className="whitespace-nowrap rounded-[25px] px-4 py-2.5 text-sm font-semibold text-[#A0A0A0] transition-colors hover:text-white"
              >
                Log In
              </Link>
              <button
                type="button"
                onClick={handleTryDemo}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-5 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF8000]"
              >
                <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Try Demo</span>
              </button>
            </>
          )}
        </div>

        <div className="flex flex-nowrap items-center gap-2 md:hidden">
          {isLoggedIn ? (
            <Link
              href="/app"
              className="flex items-center gap-1 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-3.5 py-2 text-xs font-semibold text-[#101010] transition-colors hover:bg-[#FF8000]"
            >
              <span>Start Learning</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleTryDemo}
              className="flex items-center gap-1 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-3.5 py-2 text-xs font-semibold text-[#101010] transition-colors hover:bg-[#FF8000]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>Try Demo</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-[14px] border-2 border-[#363636] p-2 text-[#A0A0A0] hover:text-white"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" strokeWidth={2} />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={2} />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-b-2 border-[#363636] bg-[#161616] px-4 py-5 md:hidden">
          <div className="flex flex-col gap-3.5">
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="text-sm font-medium text-[#A0A0A0] hover:text-white"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="text-sm font-medium text-[#A0A0A0] hover:text-white"
            >
              How It Works
            </a>
            <a
              href="#accessibility"
              onClick={() => setMobileMenuOpen(false)}
              className="text-sm font-medium text-[#A0A0A0] hover:text-white"
            >
              Accessibility
            </a>
            {isLoggedIn ? (
              <div className="mt-2 border-t border-[#363636] pt-4">
                <Link
                  href="/app"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] hover:bg-[#FF8000]"
                >
                  <span>Start Learning</span>
                  <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
                </Link>
              </div>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2.5 border-t border-[#363636] pt-4">
                <Link
                  href="/auth?mode=login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center whitespace-nowrap rounded-[25px] border-2 border-[#363636] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1A1A1A]"
                >
                  Log In
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleTryDemo();
                  }}
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 py-2.5 text-sm font-semibold text-[#101010] hover:bg-[#FF8000]"
                >
                  <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>Try Demo</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
