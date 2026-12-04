"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { User, LogOut } from "lucide-react";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";
import { clearGuest, isGuest } from "@/lib/auth/guest";

export function AuthChip() {
  const router = useRouter();
  const [label, setLabel] = useState<string>("Guest Student");

  useEffect(() => {
    let mounted = true;

    async function loadIdentity() {
      const supabase = getBrowserSupabase();
      if (!supabase) {
        if (mounted) setLabel(isGuest() ? "Guest Student" : "Student");
        return;
      }

      try {
        const { data } = await supabase.auth.getUser();
        if (data.user?.email && mounted) {
          setLabel(data.user.email.split("@")[0]);
        } else if (mounted) {
          setLabel(isGuest() ? "Guest Student" : "Student");
        }
      } catch {
        if (mounted) setLabel("Student");
      }
    }

    loadIdentity();

    return () => {
      mounted = false;
    };
  }, []);

  const handleLogout = async () => {
    clearGuest();
    const supabase = getBrowserSupabase();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
      }
    }
    router.push("/");
  };

  return (
    <div className="flex items-center gap-2 rounded-[25px] border-2 border-[#363636] bg-[#161616] px-3 py-1 text-xs text-white">
      <div className="flex items-center gap-1.5 font-medium text-[#FFAE00]">
        <User className="h-3.5 w-3.5" strokeWidth={2} />
        <span className="max-w-[120px] truncate sm:max-w-[180px]">{label}</span>
      </div>
      <button
        type="button"
        onClick={handleLogout}
        title="Log Out"
        className="flex items-center gap-1 text-[#A0A0A0] transition-colors hover:text-red-400"
      >
        <LogOut className="h-3 w-3" strokeWidth={2} />
        <span className="hidden sm:inline">Log Out</span>
      </button>
    </div>
  );
}
