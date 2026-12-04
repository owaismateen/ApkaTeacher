export const STUDENT_PROFILE_KEYS = [
  "aapka_teacher_student",
  "aapka_teacher_student_profile",
] as const;

export const STUDENT_ID_KEY = "aapka_teacher_student_id";

export function generateUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getStoredStudentId(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  const directId = localStorage.getItem(STUDENT_ID_KEY);
  if (directId && directId.trim()) {
    return directId.trim();
  }
  for (const key of STUDENT_PROFILE_KEYS) {
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { id?: string };
        if (parsed?.id && typeof parsed.id === "string") {
          return parsed.id.trim();
        }
      } catch {}
    }
  }
  return null;
}

export function ensureStudentId(defaultName = "Guest Learner"): string {
  if (typeof window === "undefined") {
    return generateUUID();
  }
  const existingId = getStoredStudentId();
  if (existingId) {
    return existingId;
  }
  const newId = generateUUID();
  const profile = {
    id: newId,
    name: defaultName,
    board: "General",
    grade: "General",
    accessibility_mode: "standard",
    created_at: new Date().toISOString(),
  };
  localStorage.setItem(STUDENT_ID_KEY, newId);
  for (const key of STUDENT_PROFILE_KEYS) {
    localStorage.setItem(key, JSON.stringify(profile));
  }
  return newId;
}

export function saveLocalStudentProfile(profile: {
  id: string;
  name: string;
  grade?: string;
  board?: string;
  accessibility_mode?: string;
  created_at?: string;
}): void {
  if (typeof window === "undefined") {
    return;
  }
  localStorage.setItem(STUDENT_ID_KEY, profile.id);
  const fullProfile = {
    id: profile.id,
    name: profile.name,
    board: profile.board || "General",
    grade: profile.grade || "General",
    accessibility_mode: profile.accessibility_mode || "standard",
    created_at: profile.created_at || new Date().toISOString(),
  };
  for (const key of STUDENT_PROFILE_KEYS) {
    localStorage.setItem(key, JSON.stringify(fullProfile));
  }
}
