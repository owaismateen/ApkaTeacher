import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Database } from "@/lib/supabase";

let browserClient: SupabaseClient<Database> | null = null;

export function getBrowserSupabase(): SupabaseClient<Database> | null {
  if (browserClient) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) return null;

  let normalizedUrl = url.trim();
  try {
    normalizedUrl = new URL(normalizedUrl).origin;
  } catch {
    normalizedUrl = normalizedUrl.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
  }

  browserClient = createClient<Database>(normalizedUrl, anonKey.trim(), {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return browserClient;
}
