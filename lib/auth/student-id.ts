import type { StudentProfile } from "@/types";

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
}): StudentProfile {
  const fullProfile: StudentProfile = {
    id: profile.id,
    name: profile.name,
    board: profile.board || "General",
    grade: profile.grade || "General",
    accessibility_mode:
      profile.accessibility_mode === "dyslexia" ||
      profile.accessibility_mode === "low-vision" ||
      profile.accessibility_mode === "voice"
        ? profile.accessibility_mode
        : "standard",
    created_at: profile.created_at || new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    localStorage.setItem(STUDENT_ID_KEY, profile.id);
    for (const key of STUDENT_PROFILE_KEYS) {
      localStorage.setItem(key, JSON.stringify(fullProfile));
    }
  }
  return fullProfile;
}

export function getStoredStudentProfile(): StudentProfile | null {
  if (typeof window === "undefined") {
    return null;
  }
  for (const key of STUDENT_PROFILE_KEYS) {
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as StudentProfile;
        if (parsed?.id && typeof parsed.id === "string") {
          return parsed;
        }
      } catch {}
    }
  }
  return null;
}

export function buildStudentProfileFromUser(user: {
  id: string;
  user_metadata?: Record<string, unknown>;
  created_at?: string;
}): StudentProfile {
  const meta = user.user_metadata || {};
  const studentId =
    typeof meta.student_id === "string" && meta.student_id.trim()
      ? meta.student_id.trim()
      : user.id;
  const fullName =
    typeof meta.full_name === "string" && meta.full_name.trim()
      ? meta.full_name.trim()
      : "Student";
  const grade =
    typeof meta.grade_level === "string" && meta.grade_level.trim()
      ? meta.grade_level.trim()
      : "General";
  const subject =
    typeof meta.primary_subject === "string" ? meta.primary_subject.trim() : "";
  const goal =
    typeof meta.study_goal === "string" ? meta.study_goal.trim() : "";
  const focus = [subject, goal].filter(Boolean).join(" • ");

  return saveLocalStudentProfile({
    id: studentId,
    name: fullName,
    grade,
    board: focus || "General",
    created_at: user.created_at,
  });
}
