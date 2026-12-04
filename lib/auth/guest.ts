import { ensureStudentId } from "./student-id";

export function isGuest(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("aks_guest") === "1";
}

export function enterAsGuest(): string {
  if (typeof window === "undefined") return "";
  localStorage.setItem("aks_guest", "1");
  return ensureStudentId();
}

export function clearGuest(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("aks_guest");
}
