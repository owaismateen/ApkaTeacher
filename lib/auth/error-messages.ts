export function formatAuthError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || "");
  if (!raw.trim()) {
    return fallback;
  }
  if (/email\s+rate\s+limit\s+exceeded|over_email_send_rate_limit|rate\s+limit/i.test(raw)) {
    return "Email sending limit reached right now (Supabase allows a limited number of emails per hour on the default SMTP server). Please wait a few minutes and try again, or click Continue as Guest above to start immediately.";
  }
  return raw;
}
