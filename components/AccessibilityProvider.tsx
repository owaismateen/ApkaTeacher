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

type CachedTtsEntry =
  | {
      fallback: false;
      objectUrl: string;
      speedApplied: boolean;
    }
  | {
      fallback: true;
    };

const MAX_TTS_CACHE_ENTRIES = 80;
const ttsAudioCache = new Map<string, CachedTtsEntry>();
const inFlightTtsFetches = new Map<string, Promise<CachedTtsEntry>>();

function buildTtsCacheKey(
  text: string,
  lang: "ur" | "en",
  emotion: TeacherEmotion,
  speed: TtsPlaybackSpeed
): string {
  return `${lang}|${emotion}|${speed}|${text}`;
}

function setTtsCacheEntry(key: string, entry: CachedTtsEntry): void {
  if (ttsAudioCache.size >= MAX_TTS_CACHE_ENTRIES && !ttsAudioCache.has(key)) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) {
      const oldest = ttsAudioCache.get(oldestKey);
      if (oldest && !oldest.fallback) {
        URL.revokeObjectURL(oldest.objectUrl);
      }
      ttsAudioCache.delete(oldestKey);
    }
  }
  ttsAudioCache.set(key, entry);
}

function splitFirstSegmentUnderLimit(text: string, maxLen = 135): [string, string] {
  if (text.length <= maxLen) {
    return [text, ""];
  }
  const slice = text.slice(0, maxLen);
  const breakIdx = Math.max(
    slice.lastIndexOf("،"),
    slice.lastIndexOf(","),
    slice.lastIndexOf("؛"),
    slice.lastIndexOf(";")
  );
  const spaceIdx = slice.lastIndexOf(" ");
  const cut = breakIdx >= 40 ? breakIdx + 1 : spaceIdx >= 40 ? spaceIdx : maxLen;
  return [text.slice(0, cut).trim(), text.slice(cut).trim()];
}

function splitIntoSpeechChunks(text: string): string[] {
  const clean = text.trim();
  if (!clean) {
    return [];
  }
  if (clean.length <= 135) {
    return [clean];
  }

  const sentences = clean
    .split(/(?<=[۔.!?؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) {
    return [clean];
  }

  const chunks: string[] = [];
  const [firstHead, firstTail] = splitFirstSegmentUnderLimit(sentences[0], 135);
  if (firstHead) {
    chunks.push(firstHead);
  }

  const remaining: string[] = [];
  if (firstTail) {
    remaining.push(firstTail);
  }
  for (let i = 1; i < sentences.length; i++) {
    remaining.push(sentences[i]);
  }

  let buffer = "";
  for (const part of remaining) {
    if (!buffer) {
      if (part.length <= 220) {
        buffer = part;
      } else {
        const [head, tail] = splitFirstSegmentUnderLimit(part, 200);
        if (head) chunks.push(head);
        buffer = tail;
      }
    } else if (buffer.length + 1 + part.length <= 220) {
      buffer = `${buffer} ${part}`;
    } else {
      chunks.push(buffer);
      buffer = part;
    }
  }
  if (buffer) {
    chunks.push(buffer);
  }

  return chunks;
}

async function fetchOrGetCachedTtsClip(
  text: string,
  lang: "ur" | "en",
  emotion: TeacherEmotion,
  speed: TtsPlaybackSpeed
): Promise<CachedTtsEntry> {
  const key = buildTtsCacheKey(text, lang, emotion, speed);
  const existing = ttsAudioCache.get(key);
  if (existing) {
    return existing;
  }

  const inFlight = inFlightTtsFetches.get(key);
  if (inFlight) {
    return inFlight;
  }

  const requestPromise = (async (): Promise<CachedTtsEntry> => {
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          lang,
          emotion,
          speed,
        }),
      });

      if (!res.ok) {
        return { fallback: true };
      }

      const data = (await res.json()) as {
        fallback?: boolean;
        audioBase64?: string;
        mimeType?: string;
        speedApplied?: boolean;
      };

      if (data.fallback || !data.audioBase64) {
        return { fallback: true };
      }

      const mime = data.mimeType || "audio/mpeg";
      const binaryString = atob(data.audioBase64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mime });
      const objectUrl = URL.createObjectURL(blob);
      const entry: CachedTtsEntry = {
        fallback: false,
        objectUrl,
        speedApplied: Boolean(data.speedApplied),
      };
      setTtsCacheEntry(key, entry);
      return entry;
    } catch {
      return { fallback: true };
    } finally {
      inFlightTtsFetches.delete(key);
    }
  })();

  inFlightTtsFetches.set(key, requestPromise);
  return requestPromise;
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
}

const MODE_STORAGE_KEY = "aapka_teacher_mode";
const SPEED_STORAGE_KEY = "aapka_teacher_tts_speed";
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
  const [ttsSpeed, setTtsSpeedState] = useState<TtsPlaybackSpeed>(1);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackTokenRef = useRef<number>(0);
  const activeResolveRef = useRef<(() => void) | null>(null);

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
    playbackTokenRef.current += 1;
    if (activeResolveRef.current) {
      const resolvePending = activeResolveRef.current;
      activeResolveRef.current = null;
      resolvePending();
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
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
    (
      text: string,
      lang: "ur" | "en",
      speed: TtsPlaybackSpeed = 1,
      token?: number
    ): Promise<void> => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return Promise.resolve();
      }
      if (token !== undefined && playbackTokenRef.current !== token) {
        return Promise.resolve();
      }

      return new Promise((resolve) => {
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
        utterance.rate = speed;
        utterance.pitch = 0.9;

        const finish = () => {
          if (activeResolveRef.current === finish) {
            activeResolveRef.current = null;
          }
          resolve();
        };

        activeResolveRef.current = finish;
        utterance.onend = finish;
        utterance.onerror = finish;
        window.speechSynthesis.speak(utterance);
      });
    },
    []
  );

  const playCachedEntry = useCallback(
    (
      entry: CachedTtsEntry,
      chunkText: string,
      lang: "ur" | "en",
      speed: TtsPlaybackSpeed,
      token: number
    ): Promise<void> => {
      if (playbackTokenRef.current !== token) {
        return Promise.resolve();
      }
      if (entry.fallback) {
        return speakWithBrowserFallback(chunkText, lang, speed, token);
      }

      return new Promise((resolve) => {
        const audio = new Audio(entry.objectUrl);
        if (!entry.speedApplied) {
          audio.playbackRate = speed;
        }
        audioRef.current = audio;

        const finish = () => {
          if (activeResolveRef.current === finish) {
            activeResolveRef.current = null;
          }
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          resolve();
        };

        activeResolveRef.current = finish;
        audio.onended = finish;
        audio.onerror = () => {
          finish();
        };

        audio.play().catch(() => {
          if (playbackTokenRef.current === token) {
            void speakWithBrowserFallback(chunkText, lang, speed, token).then(
              finish
            );
          } else {
            finish();
          }
        });
      });
    },
    [speakWithBrowserFallback]
  );

  const prefetchText = useCallback(
    (text: string, lang: "ur" | "en" = "ur", options?: SpeakOptions) => {
      const cleanText = text.trim();
      if (!cleanText) {
        return;
      }
      const chunks = splitIntoSpeechChunks(cleanText);
      if (chunks.length === 0) {
        return;
      }
      const resolvedSpeed = options?.speed ?? ttsSpeed;
      const resolvedEmotion = options?.emotion ?? "encouraging";
      void fetchOrGetCachedTtsClip(
        chunks[0],
        lang,
        resolvedEmotion,
        resolvedSpeed
      );
    },
    [ttsSpeed]
  );

  const speakText = useCallback(
    async (text: string, lang: "ur" | "en" = "ur", options?: SpeakOptions) => {
      const cleanText = text.trim();
      if (!cleanText) {
        return;
      }

      const resolvedSpeed = options?.speed ?? ttsSpeed;
      const resolvedEmotion = options?.emotion ?? "encouraging";
      const chunks = splitIntoSpeechChunks(cleanText);
      if (chunks.length === 0) {
        return;
      }

      stopSpeaking();
      const token = playbackTokenRef.current;
      setIsSpeaking(true);

      try {
        let nextPromise = fetchOrGetCachedTtsClip(
          chunks[0],
          lang,
          resolvedEmotion,
          resolvedSpeed
        );

        if (chunks.length > 1) {
          void fetchOrGetCachedTtsClip(
            chunks[1],
            lang,
            resolvedEmotion,
            resolvedSpeed
          );
        }

        for (let i = 0; i < chunks.length; i++) {
          if (playbackTokenRef.current !== token) {
            break;
          }
          const clip = await nextPromise;
          if (playbackTokenRef.current !== token) {
            break;
          }
          if (i + 1 < chunks.length) {
            nextPromise = fetchOrGetCachedTtsClip(
              chunks[i + 1],
              lang,
              resolvedEmotion,
              resolvedSpeed
            );
          }
          await playCachedEntry(clip, chunks[i], lang, resolvedSpeed, token);
        }
      } finally {
        if (playbackTokenRef.current === token) {
          setIsSpeaking(false);
        }
      }
    },
    [playCachedEntry, stopSpeaking, ttsSpeed]
  );

  useEffect(() => {
    const savedSpeed = Number(localStorage.getItem(SPEED_STORAGE_KEY));
    if (savedSpeed === 0.85 || savedSpeed === 1 || savedSpeed === 1.15) {
      setTtsSpeedState(savedSpeed);
    }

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

  const setTtsSpeed = useCallback((nextSpeed: TtsPlaybackSpeed) => {
    setTtsSpeedState(nextSpeed);
    if (typeof window !== "undefined") {
      localStorage.setItem(SPEED_STORAGE_KEY, String(nextSpeed));
    }
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  }, []);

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
    }),
    [
      announce,
      isHydrated,
      isSpeaking,
      liveAnnouncement,
      mode,
      prefetchText,
      resetStudent,
      setMode,
      setStudent,
      setTtsSpeed,
      speakText,
      stopSpeaking,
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
