import type { TeacherEmotion, TtsPlaybackSpeed } from "@/types";

export interface AudioSpeakOptions {
  emotion?: TeacherEmotion;
  speed?: TtsPlaybackSpeed;
}

type CachedClipEntry =
  | {
      fallback: false;
      objectUrl: string;
      speedApplied: boolean;
    }
  | {
      fallback: true;
    };

const MAX_CACHE_ENTRIES = 100;

function sanitizeSpeechPayload(raw: string): string {
  return raw
    .replace(
      /^Read the following (?:Pakistani Urdu lesson|English) text aloud[\s\S]*?:\s*/i,
      ""
    )
    .trim();
}

function splitFirstSegmentUnderLimit(
  text: string,
  maxLen = 120
): [string, string] {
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
  const cut =
    breakIdx >= 40 ? breakIdx + 1 : spaceIdx >= 40 ? spaceIdx : maxLen;
  return [text.slice(0, cut).trim(), text.slice(cut).trim()];
}

export function splitIntoSpeechChunks(text: string): string[] {
  const clean = text.trim();
  if (!clean) {
    return [];
  }
  if (clean.length <= 120) {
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
  const [firstHead, firstTail] = splitFirstSegmentUnderLimit(sentences[0], 120);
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
        if (head) {
          chunks.push(head);
        }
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

class AudioControllerSingleton {
  private currentAudio: HTMLAudioElement | null = null;
  private activeAbortController: AbortController | null = null;
  private inFlightControllers = new Set<AbortController>();
  private sessionId = 0;
  private pendingQueue: string[] = [];
  private isSpeakingState = false;
  private currentSpeed: TtsPlaybackSpeed = 1;
  private listeners = new Set<(speaking: boolean) => void>();
  private clipCache = new Map<string, CachedClipEntry>();
  private inFlightRequests = new Map<string, Promise<CachedClipEntry | null>>();
  private activeStepResolver: (() => void) | null = null;

  getSessionId(): number {
    return this.sessionId;
  }

  isSpeaking(): boolean {
    return this.isSpeakingState;
  }

  getSpeed(): TtsPlaybackSpeed {
    return this.currentSpeed;
  }

  setSpeed(speed: TtsPlaybackSpeed): void {
    this.currentSpeed = speed;
    if (this.currentAudio) {
      try {
        this.currentAudio.playbackRate = speed;
      } catch {}
    }
  }

  subscribe(listener: (speaking: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.isSpeakingState);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setSpeaking(next: boolean): void {
    if (this.isSpeakingState === next) {
      return;
    }
    this.isSpeakingState = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }

  private buildCacheKey(
    text: string,
    lang: "ur" | "en",
    emotion: TeacherEmotion,
    speed: TtsPlaybackSpeed
  ): string {
    return `${lang}|${emotion}|${speed}|${text}`;
  }

  private storeCacheEntry(key: string, entry: CachedClipEntry): void {
    if (this.clipCache.size >= MAX_CACHE_ENTRIES && !this.clipCache.has(key)) {
      const oldestKey = this.clipCache.keys().next().value;
      if (oldestKey) {
        const oldest = this.clipCache.get(oldestKey);
        if (oldest && !oldest.fallback) {
          URL.revokeObjectURL(oldest.objectUrl);
        }
        this.clipCache.delete(oldestKey);
      }
    }
    this.clipCache.set(key, entry);
  }

  stop(): void {
    this.sessionId += 1;
    this.pendingQueue = [];

    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {}
      this.activeAbortController = null;
    }

    for (const controller of this.inFlightControllers) {
      try {
        controller.abort();
      } catch {}
    }
    this.inFlightControllers.clear();
    this.inFlightRequests.clear();

    if (this.currentAudio) {
      const audio = this.currentAudio;
      this.currentAudio = null;
      audio.onended = null;
      audio.onerror = null;
      audio.onpause = null;
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.removeAttribute("src");
        audio.src = "";
        audio.load();
      } catch {}
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }

    if (this.activeStepResolver) {
      const resolve = this.activeStepResolver;
      this.activeStepResolver = null;
      resolve();
    }

    this.setSpeaking(false);
  }

  private async fetchClip(
    text: string,
    lang: "ur" | "en",
    emotion: TeacherEmotion,
    speed: TtsPlaybackSpeed,
    isPrefetch = false,
    expectedSession?: number
  ): Promise<CachedClipEntry | null> {
    if (typeof expectedSession === "number" && this.sessionId !== expectedSession) {
      return null;
    }

    const key = this.buildCacheKey(text, lang, emotion, speed);
    const cached = this.clipCache.get(key);
    if (cached) {
      return cached;
    }

    const existingPromise = this.inFlightRequests.get(key);
    if (existingPromise) {
      const existingResult = await existingPromise;
      if (typeof expectedSession === "number" && this.sessionId !== expectedSession) {
        return null;
      }
      return existingResult;
    }

    const controller = new AbortController();
    if (!isPrefetch) {
      this.activeAbortController = controller;
      this.inFlightControllers.add(controller);
    }

    const requestPromise = (async (): Promise<CachedClipEntry | null> => {
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            text,
            lang,
            emotion,
            speed,
          }),
        });

        if (
          controller.signal.aborted ||
          (typeof expectedSession === "number" && this.sessionId !== expectedSession)
        ) {
          return null;
        }

        if (!res.ok) {
          return { fallback: true };
        }

        const data = (await res.json()) as {
          fallback?: boolean;
          audioBase64?: string;
          mimeType?: string;
          speedApplied?: boolean;
        };

        if (
          controller.signal.aborted ||
          (typeof expectedSession === "number" && this.sessionId !== expectedSession)
        ) {
          return null;
        }

        if (data.fallback || !data.audioBase64 || !data.audioBase64.trim()) {
          return { fallback: true };
        }

        const mime = data.mimeType || "audio/mpeg";
        const binaryString = atob(data.audioBase64);
        if (binaryString.length === 0) {
          return { fallback: true };
        }
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mime });
        const objectUrl = URL.createObjectURL(blob);
        if (
          controller.signal.aborted ||
          (typeof expectedSession === "number" && this.sessionId !== expectedSession)
        ) {
          URL.revokeObjectURL(objectUrl);
          return null;
        }
        const entry: CachedClipEntry = {
          fallback: false,
          objectUrl,
          speedApplied: Boolean(data.speedApplied),
        };
        this.storeCacheEntry(key, entry);
        return entry;
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return null;
        }
        return { fallback: true };
      } finally {
        this.inFlightControllers.delete(controller);
        if (this.activeAbortController === controller) {
          this.activeAbortController = null;
        }
        this.inFlightRequests.delete(key);
      }
    })();

    this.inFlightRequests.set(key, requestPromise);
    return requestPromise;
  }

  prefetch(
    text: string,
    lang: "ur" | "en" = "ur",
    options?: AudioSpeakOptions
  ): void {
    if (typeof window === "undefined") {
      return;
    }
    const clean = sanitizeSpeechPayload(text);
    if (!clean) {
      return;
    }
    const chunks = splitIntoSpeechChunks(clean);
    if (chunks.length === 0) {
      return;
    }
    const resolvedSpeed = options?.speed ?? this.currentSpeed;
    const resolvedEmotion = options?.emotion ?? "encouraging";
    for (const chunk of chunks.slice(0, 2)) {
      void this.fetchClip(chunk, lang, resolvedEmotion, resolvedSpeed, true);
    }
  }

  hasCachedClip(
    text: string,
    lang: "ur" | "en" = "ur",
    options?: AudioSpeakOptions
  ): boolean {
    const chunks = splitIntoSpeechChunks(text.trim());
    if (chunks.length === 0) {
      return false;
    }
    const resolvedSpeed = options?.speed ?? this.currentSpeed;
    const resolvedEmotion = options?.emotion ?? "encouraging";
    const key = this.buildCacheKey(
      chunks[0],
      lang,
      resolvedEmotion,
      resolvedSpeed
    );
    const entry = this.clipCache.get(key);
    return Boolean(entry && !entry.fallback);
  }

  private speakBrowserFallback(
    text: string,
    lang: "ur" | "en",
    speed: TtsPlaybackSpeed,
    expectedSession: number
  ): Promise<boolean> {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      this.sessionId !== expectedSession
    ) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      if (this.sessionId !== expectedSession) {
        resolve(false);
        return;
      }

      try {
        window.speechSynthesis.cancel();
      } catch {}

      const cleanChunk = sanitizeSpeechPayload(text);
      if (!cleanChunk) {
        resolve(false);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(cleanChunk);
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

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        utterance.onend = null;
        utterance.onerror = null;
        if (this.activeStepResolver === cancelResolver) {
          this.activeStepResolver = null;
        }
        if (!ok && this.sessionId === expectedSession) {
          this.setSpeaking(false);
        }
        resolve(ok && this.sessionId === expectedSession);
      };

      const cancelResolver = () => {
        try {
          window.speechSynthesis.cancel();
        } catch {}
        finish(false);
      };
      this.activeStepResolver = cancelResolver;

      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);

      if (this.sessionId !== expectedSession) {
        finish(false);
        return;
      }

      window.speechSynthesis.speak(utterance);
    });
  }

  private playSingleEntry(
    entry: CachedClipEntry,
    chunkText: string,
    lang: "ur" | "en",
    speed: TtsPlaybackSpeed,
    expectedSession: number
  ): Promise<boolean> {
    if (this.sessionId !== expectedSession) {
      return Promise.resolve(false);
    }

    if (entry.fallback) {
      return this.speakBrowserFallback(chunkText, lang, speed, expectedSession);
    }

    return new Promise((resolve) => {
      if (this.sessionId !== expectedSession) {
        resolve(false);
        return;
      }

      const audio = new Audio(entry.objectUrl);
      if (!entry.speedApplied) {
        audio.playbackRate = speed;
      }
      this.currentAudio = audio;

      let settled = false;
      let fallbackTried = false;
      const finish = (ok: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        if (this.activeStepResolver === cancelResolver) {
          this.activeStepResolver = null;
        }
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        audio.onended = null;
        audio.onerror = null;
        if (!ok && this.sessionId === expectedSession) {
          this.setSpeaking(false);
        }
        resolve(ok && this.sessionId === expectedSession);
      };

      const triggerSingleFallback = () => {
        if (fallbackTried || this.sessionId !== expectedSession) {
          finish(false);
          return;
        }
        fallbackTried = true;
        void this.speakBrowserFallback(
          chunkText,
          lang,
          speed,
          expectedSession
        ).then((fallbackOk) => finish(fallbackOk));
      };

      const cancelResolver = () => finish(false);
      this.activeStepResolver = cancelResolver;

      audio.onended = () => finish(true);
      audio.onerror = () => triggerSingleFallback();

      audio.play().catch((err) => {
        if (this.sessionId !== expectedSession) {
          finish(false);
          return;
        }
        const isNotAllowed =
          err instanceof DOMException && err.name === "NotAllowedError";
        if (isNotAllowed && typeof document !== "undefined" && document.hidden) {
          finish(false);
          return;
        }
        triggerSingleFallback();
      });
    });
  }

  async speak(
    text: string,
    lang: "ur" | "en" = "ur",
    options?: AudioSpeakOptions
  ): Promise<boolean> {
    const cleanText = sanitizeSpeechPayload(text);
    if (!cleanText) {
      return false;
    }

    const chunks = splitIntoSpeechChunks(cleanText);
    if (chunks.length === 0) {
      return false;
    }

    const resolvedSpeed = options?.speed ?? this.currentSpeed;
    const resolvedEmotion = options?.emotion ?? "encouraging";

    this.stop();
    this.sessionId += 1;
    const activeSession = this.sessionId;
    this.pendingQueue = [...chunks];
    this.setSpeaking(true);

    let completedAll = true;

    try {
      let nextClipPromise = this.fetchClip(
        this.pendingQueue[0],
        lang,
        resolvedEmotion,
        resolvedSpeed,
        false,
        activeSession
      );

      if (this.pendingQueue.length > 1) {
        void this.fetchClip(
          this.pendingQueue[1],
          lang,
          resolvedEmotion,
          resolvedSpeed,
          false,
          activeSession
        );
      }

      while (this.pendingQueue.length > 0) {
        if (this.sessionId !== activeSession) {
          completedAll = false;
          break;
        }

        const currentChunk = this.pendingQueue.shift();
        if (!currentChunk) {
          break;
        }

        const clip = await nextClipPromise;
        if (this.sessionId !== activeSession || !clip) {
          completedAll = false;
          break;
        }

        if (this.pendingQueue.length > 0) {
          nextClipPromise = this.fetchClip(
            this.pendingQueue[0],
            lang,
            resolvedEmotion,
            resolvedSpeed,
            false,
            activeSession
          );
        }

        const chunkPlayed = await this.playSingleEntry(
          clip,
          currentChunk,
          lang,
          resolvedSpeed,
          activeSession
        );

        if (!chunkPlayed || this.sessionId !== activeSession) {
          completedAll = false;
          break;
        }
      }
    } finally {
      if (this.sessionId === activeSession) {
        this.pendingQueue = [];
        this.setSpeaking(false);
      }
    }

    return completedAll && this.sessionId === activeSession;
  }
}

export const audioController = new AudioControllerSingleton();
