"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";
import { clearGuest, isGuest } from "@/lib/auth/guest";

interface AuthGateProps {
  children: React.ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;

    async function checkAuth() {
      const supabase = getBrowserSupabase();
      if (supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data.session) {
            clearGuest();
            if (mounted) setAuthorized(true);
            return;
          }
        } catch {
        }
      }

      if (isGuest()) {
        if (mounted) setAuthorized(true);
        return;
      }

      if (!supabase) {
        if (mounted) setAuthorized(true);
        return;
      }

      if (mounted) {
        setAuthorized(false);
        router.replace("/auth");
      }
    }

    void checkAuth();

    return () => {
      mounted = false;
    };
  }, [router]);

  if (authorized === null) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#363636] border-t-[#FFAE00]" />
          <span className="text-sm text-[#A0A0A0]">Checking workspace access...</span>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return null;
  }

  return <>{children}</>;
}
