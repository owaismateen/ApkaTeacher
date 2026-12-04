"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { audioController } from "@/lib/audioController";
import { buildStudentProfileFromUser } from "@/lib/auth/student-id";
import { getBrowserSupabase } from "@/lib/auth/supabase-browser";
import type {
  AccessibilityMode,
  StudentProfile,
  TeacherEmotion,
  TtsPlaybackSpeed,
} from "@/types";

export interface SpeakOptions {
  emotion?: TeacherEmotion;
  speed?: TtsPlaybackSpeed;
}

interface AccessibilityContextValue {
  mode: AccessibilityMode;
  setMode: (nextMode: AccessibilityMode) => Promise<void>;
  student: StudentProfile | null;
  setStudent: (student: StudentProfile | null) => void;
  isHydrated: boolean;
  isSpeaking: boolean;
  ttsSpeed: TtsPlaybackSpeed;
  setTtsSpeed: (speed: TtsPlaybackSpeed) => void;
  speakText: (
    text: string,
    lang?: "ur" | "en",
    options?: SpeakOptions
  ) => Promise<void>;
  prefetchText: (
    text: string,
    lang?: "ur" | "en",
    options?: SpeakOptions
  ) => void;
  stopSpeaking: () => void;
  liveAnnouncement: string;
  announce: (message: string) => void;
  resetStudent: () => void;
  focusGuardEnabled: boolean;
  setFocusGuardEnabled: (enabled: boolean) => void;
  toggleFocusGuard: () => void;
}

const MODE_STORAGE_KEY = "aapka_teacher_mode";
const SPEED_STORAGE_KEY = "aapka_teacher_tts_speed";
const STUDENT_ID_STORAGE_KEY = "aapka_teacher_student_id";
const STUDENT_PROFILE_STORAGE_KEY = "aapka_teacher_student";
const FOCUS_GUARD_STORAGE_KEY = "aapka_teacher_focus_guard";

const AccessibilityContext = createContext<AccessibilityContextValue | null>(
  null
);

export function AccessibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mode, setModeState] = useState<AccessibilityMode>("standard");
  const [student, setStudentState] = useState<StudentProfile | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsSpeed, setTtsSpeedState] = useState<TtsPlaybackSpeed>(1);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [focusGuardEnabled, setFocusGuardEnabledState] = useState<boolean>(true);

  const applyModeToDocument = useCallback((nextMode: AccessibilityMode) => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-a11y-mode", nextMode);
    }
  }, []);

  const announce = useCallback((message: string) => {
    setLiveAnnouncement("");
    setTimeout(() => {
      setLiveAnnouncement(message);
    }, 30);
  }, []);

  const stopSpeaking = useCallback(() => {
    audioController.stop();
  }, []);

  const prefetchText = useCallback(
    (text: string, lang: "ur" | "en" = "ur", options?: SpeakOptions) => {
      const resolvedSpeed = options?.speed ?? ttsSpeed;
      const resolvedEmotion = options?.emotion ?? "encouraging";
      audioController.prefetch(text, lang, {
        speed: resolvedSpeed,
        emotion: resolvedEmotion,
      });
    },
    [ttsSpeed]
  );

  const speakText = useCallback(
    async (text: string, lang: "ur" | "en" = "ur", options?: SpeakOptions) => {
      const resolvedSpeed = options?.speed ?? ttsSpeed;
      const resolvedEmotion = options?.emotion ?? "encouraging";
      await audioController.speak(text, lang, {
        speed: resolvedSpeed,
        emotion: resolvedEmotion,
      });
    },
    [ttsSpeed]
  );

  useEffect(() => {
    const unsubscribe = audioController.subscribe((speaking) => {
      setIsSpeaking(speaking);
    });

    const savedSpeed = Number(localStorage.getItem(SPEED_STORAGE_KEY));
    if (savedSpeed === 0.85 || savedSpeed === 1 || savedSpeed === 1.15) {
      setTtsSpeedState(savedSpeed);
      audioController.setSpeed(savedSpeed);
    }

    const savedFocusGuard = localStorage.getItem(FOCUS_GUARD_STORAGE_KEY);
    if (savedFocusGuard === "0") {
      setFocusGuardEnabledState(false);
    }

    const savedMode = localStorage.getItem(
      MODE_STORAGE_KEY
    ) as AccessibilityMode | null;
    if (
      savedMode === "standard" ||
      savedMode === "dyslexia" ||
      savedMode === "low-vision" ||
      savedMode === "voice"
    ) {
      setModeState(savedMode);
      applyModeToDocument(savedMode);
    } else {
      applyModeToDocument("standard");
    }

    let mounted = true;

    const hydrateStudentFromDb = (studentId: string) => {
      fetch(`/api/students?studentId=${encodeURIComponent(studentId)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { student?: StudentProfile } | null) => {
          if (mounted && data?.student) {
            setStudentState(data.student);
            localStorage.setItem(
              STUDENT_PROFILE_STORAGE_KEY,
              JSON.stringify(data.student)
            );
          }
        })
        .catch(() => {});
    };

    const savedProfileRaw = localStorage.getItem(STUDENT_PROFILE_STORAGE_KEY);
    let hasLocalProfile = false;
    if (savedProfileRaw) {
      try {
        const parsed = JSON.parse(savedProfileRaw) as StudentProfile;
        if (parsed && parsed.id) {
          hasLocalProfile = true;
          setStudentState(parsed);
          if (!savedMode && parsed.accessibility_mode) {
            setModeState(parsed.accessibility_mode);
            applyModeToDocument(parsed.accessibility_mode);
          }
        }
      } catch {
        localStorage.removeItem(STUDENT_PROFILE_STORAGE_KEY);
      }
    }

    const savedId = localStorage.getItem(STUDENT_ID_STORAGE_KEY);
    if (savedId) {
      hydrateStudentFromDb(savedId);
    }

    const supabase = getBrowserSupabase();
    if (!supabase || hasLocalProfile) {
      setIsHydrated(true);
    } else {
      void supabase.auth
        .getSession()
        .then(({ data }) => {
          if (!mounted) return;
          if (data.session?.user) {
            const restored = buildStudentProfileFromUser(data.session.user);
            setStudentState(restored);
            hydrateStudentFromDb(restored.id);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (mounted) {
            setIsHydrated(true);
          }
        });
    }

    const authSubscription = supabase
      ? supabase.auth.onAuthStateChange((event, session) => {
          if (!mounted) return;
          if (event === "SIGNED_OUT") {
            setStudentState(null);
            return;
          }
          if (session?.user && !localStorage.getItem(STUDENT_PROFILE_STORAGE_KEY)) {
            const restored = buildStudentProfileFromUser(session.user);
            setStudentState(restored);
            hydrateStudentFromDb(restored.id);
          }
        })
      : null;

    return () => {
      mounted = false;
      authSubscription?.data.subscription.unsubscribe();
      unsubscribe();
      audioController.stop();
    };
  }, [applyModeToDocument]);

  const setStudent = useCallback(
    (nextStudent: StudentProfile | null) => {
      setStudentState(nextStudent);
      if (nextStudent) {
        localStorage.setItem(STUDENT_ID_STORAGE_KEY, nextStudent.id);
        localStorage.setItem(
          STUDENT_PROFILE_STORAGE_KEY,
          JSON.stringify(nextStudent)
        );
        if (nextStudent.accessibility_mode) {
          setModeState(nextStudent.accessibility_mode);
          localStorage.setItem(MODE_STORAGE_KEY, nextStudent.accessibility_mode);
          applyModeToDocument(nextStudent.accessibility_mode);
        }
      } else {
        localStorage.removeItem(STUDENT_ID_STORAGE_KEY);
        localStorage.removeItem(STUDENT_PROFILE_STORAGE_KEY);
      }
    },
    [applyModeToDocument]
  );

  const resetStudent = useCallback(() => {
    audioController.stop();
    setStudent(null);
  }, [setStudent]);

  const setMode = useCallback(
    async (nextMode: AccessibilityMode) => {
      setModeState(nextMode);
      localStorage.setItem(MODE_STORAGE_KEY, nextMode);
      applyModeToDocument(nextMode);

      const modeLabels: Record<AccessibilityMode, string> = {
        standard: "Standard Mode active.",
        dyslexia: "Dyslexia Friendly Mode active.",
        "low-vision": "Low-Vision High Contrast Mode active.",
        voice: "Screen-Free Voice Mode active. Press Spacebar to speak or listen.",
      };
      announce(modeLabels[nextMode]);

      if (nextMode === "voice") {
        void speakText(
          "وائس موڈ آن ہو گیا ہے۔ بولنے یا سننے کے لیے اسپیس بار دبائیں۔",
          "ur"
        );
      }

      if (student?.id) {
        const updatedStudent = { ...student, accessibility_mode: nextMode };
        setStudentState(updatedStudent);
        localStorage.setItem(
          STUDENT_PROFILE_STORAGE_KEY,
          JSON.stringify(updatedStudent)
        );

        try {
          await fetch("/api/students", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: student.id,
              accessibility_mode: nextMode,
            }),
          });
        } catch {
          return;
        }
      }
    },
    [announce, applyModeToDocument, speakText, student]
  );

  const setTtsSpeed = useCallback((nextSpeed: TtsPlaybackSpeed) => {
    setTtsSpeedState(nextSpeed);
    audioController.setSpeed(nextSpeed);
    if (typeof window !== "undefined") {
      localStorage.setItem(SPEED_STORAGE_KEY, String(nextSpeed));
    }
  }, []);

  const setFocusGuardEnabled = useCallback(
    (enabled: boolean) => {
      if (typeof window !== "undefined") {
        localStorage.setItem(FOCUS_GUARD_STORAGE_KEY, enabled ? "1" : "0");
      }
      if (!enabled) {
        audioController.stop();
      }
      setFocusGuardEnabledState(enabled);
      announce(enabled ? "Focus Guard turned ON." : "Focus Guard turned OFF.");
    },
    [announce]
  );

  const toggleFocusGuard = useCallback(() => {
    setFocusGuardEnabled(!focusGuardEnabled);
  }, [focusGuardEnabled, setFocusGuardEnabled]);

  const value = useMemo<AccessibilityContextValue>(
    () => ({
      mode,
      setMode,
      student,
      setStudent,
      isHydrated,
      isSpeaking,
      ttsSpeed,
      setTtsSpeed,
      speakText,
      prefetchText,
      stopSpeaking,
      liveAnnouncement,
      announce,
      resetStudent,
      focusGuardEnabled,
      setFocusGuardEnabled,
      toggleFocusGuard,
    }),
    [
      announce,
      focusGuardEnabled,
      isHydrated,
      isSpeaking,
      liveAnnouncement,
      mode,
      prefetchText,
      resetStudent,
      setFocusGuardEnabled,
      setMode,
      setStudent,
      setTtsSpeed,
      speakText,
      stopSpeaking,
      toggleFocusGuard,
      ttsSpeed,
    ]
  );

  return (
    <AccessibilityContext.Provider value={value}>
      <div
        className={
          mode === "dyslexia"
            ? "min-h-screen tracking-wide leading-loose"
            : mode === "low-vision"
              ? "min-h-screen text-xl"
              : "min-h-screen"
        }
        style={{
          backgroundColor: "var(--app-bg)",
          color: "var(--app-text)",
        }}
      >
        <div
          aria-live={mode === "voice" ? "assertive" : "polite"}
          aria-atomic="true"
          className="sr-only"
        >
          {liveAnnouncement}
        </div>
        {children}
      </div>
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error(
      "useAccessibility must be used within an AccessibilityProvider."
    );
  }
  return ctx;
}
