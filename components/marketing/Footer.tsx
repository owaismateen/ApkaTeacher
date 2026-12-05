"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useIsLoggedIn } from "@/lib/auth/use-logged-in";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function Footer() {
  const isLoggedIn = useIsLoggedIn();
  return (
    <footer className="w-full border-t-2 border-[#363636] bg-[#101010] py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 text-center sm:px-6 md:flex-row md:items-center md:justify-between md:text-left">
        <div className="flex min-w-0 flex-col items-center gap-1.5 text-center md:items-start md:text-left">
          <BrandLogo
            size="sm"
            subtitle="Your Bilingual Urdu & English AI Study Partner."
            centeredOnMobile
          />
          <p className="mt-1 text-xs text-[#A0A0A0]">
            Built by{" "}
            <a
              href="https://www.linkedin.com/in/realmuhammadowais/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#FFAE00] underline-offset-4 transition-colors hover:text-[#FF8000] hover:underline"
            >
              Owais
            </a>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs font-medium text-[#A0A0A0]">
          <a href="#features" className="whitespace-nowrap transition-colors hover:text-white">
            Features
          </a>
          <a href="#how-it-works" className="whitespace-nowrap transition-colors hover:text-white">
            How It Works
          </a>
          <a href="#accessibility" className="whitespace-nowrap transition-colors hover:text-white">
            Accessibility
          </a>
          {isLoggedIn ? (
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 py-2 text-xs font-semibold text-[#101010] transition-colors hover:bg-[#FF8000]"
            >
              <span>Start Learning</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            </Link>
          ) : (
            <Link href="/auth?mode=login" className="whitespace-nowrap transition-colors hover:text-white">
              Log In
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
