"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { AccessibilityMode, StudentProfile } from "@/types";

interface AccessibilityContextValue {
  mode: AccessibilityMode;
  setMode: (nextMode: AccessibilityMode) => Promise<void>;
  student: StudentProfile | null;
  setStudent: (student: StudentProfile | null) => void;
  isHydrated: boolean;
  isSpeaking: boolean;
  speakText: (text: string, lang?: "ur" | "en") => Promise<void>;
  stopSpeaking: () => void;
  liveAnnouncement: string;
  announce: (message: string) => void;
  resetStudent: () => void;
}

const MODE_STORAGE_KEY = "aapka_teacher_mode";
const STUDENT_ID_STORAGE_KEY = "aapka_teacher_student_id";
const STUDENT_PROFILE_STORAGE_KEY = "aapka_teacher_student";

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
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);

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
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakWithBrowserFallback = useCallback(
    (text: string, lang: "ur" | "en") => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setIsSpeaking(false);
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const targetPrefix = lang === "en" ? "en" : "ur";
      const isMaleVoiceName = (name: string) =>
        /male|man|asif|salman|ravi|prabhat|hemant|david|mark|daniel|george|guy|alex/i.test(
          name
        );
      const matchedVoice =
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith("ur") && isMaleVoiceName(v.name)
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("ur-pk")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("ur-in")) ||
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith(targetPrefix) &&
            isMaleVoiceName(v.name)
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));

      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }
      utterance.lang = lang === "en" ? "en-US" : "ur-PK";
      utterance.rate = 1.02;
      utterance.pitch = 0.9;

      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const speakText = useCallback(
    async (text: string, lang: "ur" | "en" = "ur") => {
      const cleanText = text.trim();
      if (!cleanText) {
        return;
      }

      stopSpeaking();
      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setIsSpeaking(true);

      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: cleanText, lang }),
          signal: controller.signal,
        });

        if (controller.signal.aborted) {
          return;
        }

        if (!res.ok) {
          speakWithBrowserFallback(cleanText, lang);
          return;
        }

        const data = (await res.json()) as {
          fallback?: boolean;
          audioBase64?: string;
          mimeType?: string;
        };

        if (controller.signal.aborted) {
          return;
        }

        if (data.fallback || !data.audioBase64) {
          speakWithBrowserFallback(cleanText, lang);
          return;
        }

        const mime = data.mimeType || "audio/mpeg";
        const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
        audioRef.current = audio;
        audio.onended = () => {
          setIsSpeaking(false);
          audioRef.current = null;
        };
        audio.onerror = () => {
          audioRef.current = null;
          speakWithBrowserFallback(cleanText, lang);
        };
        await audio.play();
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          speakWithBrowserFallback(cleanText, lang);
        }
      } finally {
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
      }
    },
    [speakWithBrowserFallback, stopSpeaking]
  );

  useEffect(() => {
    const savedMode = localStorage.getItem(MODE_STORAGE_KEY) as AccessibilityMode | null;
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

    const savedProfileRaw = localStorage.getItem(STUDENT_PROFILE_STORAGE_KEY);
    if (savedProfileRaw) {
      try {
        const parsed = JSON.parse(savedProfileRaw) as StudentProfile;
        if (parsed && parsed.id) {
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
      fetch(`/api/students?studentId=${encodeURIComponent(savedId)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { student?: StudentProfile } | null) => {
          if (data?.student) {
            setStudentState(data.student);
            localStorage.setItem(
              STUDENT_PROFILE_STORAGE_KEY,
              JSON.stringify(data.student)
            );
          }
        })
        .catch(() => {});
    }

    setIsHydrated(true);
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
    stopSpeaking();
    setStudent(null);
  }, [setStudent, stopSpeaking]);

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

  const value = useMemo<AccessibilityContextValue>(
    () => ({
      mode,
      setMode,
      student,
      setStudent,
      isHydrated,
      isSpeaking,
      speakText,
      stopSpeaking,
      liveAnnouncement,
      announce,
      resetStudent,
    }),
    [
      announce,
      isHydrated,
      isSpeaking,
      liveAnnouncement,
      mode,
      resetStudent,
      setMode,
      setStudent,
      speakText,
      stopSpeaking,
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
