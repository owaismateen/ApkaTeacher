export interface PasswordStrengthResult {
  label: "Weak" | "Medium" | "Strong";
  badgeStyle: string;
}

export function getPasswordStrength(pw: string): PasswordStrengthResult {
  const hasMinLen = pw.length >= 8;
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasNumber = /\d/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  const varietyCount = [hasUpper, hasLower, hasNumber, hasSymbol].filter(Boolean).length;

  if (hasMinLen && hasUpper && hasLower && hasNumber && hasSymbol) {
    return {
      label: "Strong",
      badgeStyle: "border-emerald-500/50 bg-emerald-500/15 text-emerald-400",
    };
  }
  if (hasMinLen && varietyCount >= 2) {
    return {
      label: "Medium",
      badgeStyle: "border-[#FFAE00]/50 bg-[#FFAE00]/15 text-[#FFAE00]",
    };
  }
  return {
    label: "Weak",
    badgeStyle: "border-red-500/50 bg-red-500/15 text-red-400",
  };
}
