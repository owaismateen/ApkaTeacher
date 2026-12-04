"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

interface UseVoiceRecorderVadOptions {
  onAudioReady: (audioBase64: string, mimeType: string) => Promise<void> | void;
  onSpeechActivity?: () => void;
  onTooShort?: (wasVadAutoStop: boolean) => void;
  onError?: (message: string) => void;
}

const SPEECH_RMS_THRESHOLD = 0.024;
const SILENCE_RMS_THRESHOLD = 0.017;
const VAD_SILENCE_STOP_MS = 2200;

export function useVoiceRecorderVad({
  onAudioReady,
  onSpeechActivity,
  onTooShort,
  onError,
}: UseVoiceRecorderVadOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vadIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vadAudioCtxRef = useRef<AudioContext | null>(null);
  const discardNextRef = useRef<boolean>(false);
  const vadAutoStoppedRef = useRef<boolean>(false);
  const isRecordingRef = useRef<boolean>(false);

  const onAudioReadyRef = useRef(onAudioReady);
  const onSpeechActivityRef = useRef(onSpeechActivity);
  const onTooShortRef = useRef(onTooShort);
  const onErrorRef = useRef(onError);
  onAudioReadyRef.current = onAudioReady;
  onSpeechActivityRef.current = onSpeechActivity;
  onTooShortRef.current = onTooShort;
  onErrorRef.current = onError;

  const cleanupResources = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (vadAudioCtxRef.current) {
      void vadAudioCtxRef.current.close().catch(() => {});
      vadAudioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setActiveStream(null);
  }, []);

  useEffect(() => {
    return () => {
      discardNextRef.current = true;
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      cleanupResources();
    };
  }, [cleanupResources]);

  const stopRecording = useCallback((discard = false) => {
    discardNextRef.current = discard;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    isRecordingRef.current = false;
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(
    async (enableVadAutoStop = false): Promise<boolean> => {
      if (isRecordingRef.current) {
        return true;
      }

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        onErrorRef.current?.(
          "Microphone recording is not supported in this browser."
        );
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        setActiveStream(stream);
        discardNextRef.current = false;
        vadAutoStoppedRef.current = false;

        const mimeType = getSupportedAudioMimeType();
        let recorder: MediaRecorder;
        try {
          recorder = mimeType
            ? new MediaRecorder(stream, {
                mimeType,
                audioBitsPerSecond: 24000,
              })
            : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
        } catch {
          recorder = mimeType
            ? new MediaRecorder(stream, { mimeType })
            : new MediaRecorder(stream);
        }

        audioChunksRef.current = [];
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        recorder.onstop = async () => {
          const shouldDiscard = discardNextRef.current;
          const wasVadStop = vadAutoStoppedRef.current;
          discardNextRef.current = false;
          vadAutoStoppedRef.current = false;
          isRecordingRef.current = false;
          setIsRecording(false);

          const finalMime = recorder.mimeType || mimeType || "audio/webm";
          const blob = new Blob(audioChunksRef.current, { type: finalMime });
          cleanupResources();

          if (shouldDiscard) {
            return;
          }

          if (blob.size < 400) {
            onTooShortRef.current?.(wasVadStop);
            return;
          }

          try {
            const base64 = await blobToBase64(blob);
            const cleanMime = finalMime.split(";")[0] || "audio/webm";
            await onAudioReadyRef.current(base64, cleanMime);
          } catch (err) {
            onErrorRef.current?.(
              err instanceof Error ? err.message : "Audio processing failed."
            );
          }
        };

        setRecordingSeconds(0);
        timerRef.current = setInterval(() => {
          setRecordingSeconds((prev) => prev + 1);
        }, 1000);

        if (typeof AudioContext !== "undefined") {
          try {
            const audioCtx = new AudioContext();
            if (audioCtx.state === "suspended") {
              void audioCtx.resume().catch(() => {});
            }
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.5;
            source.connect(analyser);
            vadAudioCtxRef.current = audioCtx;

            const timeData = new Uint8Array(analyser.fftSize);
            let speechDetected = false;
            let silenceStartedAt: number | null = null;

            vadIntervalRef.current = setInterval(() => {
              if (!isRecordingRef.current) {
                return;
              }
              analyser.getByteTimeDomainData(timeData);
              let sumSquares = 0;
              for (let i = 0; i < timeData.length; i++) {
                const centered = (timeData[i] - 128) / 128;
                sumSquares += centered * centered;
              }
              const rms = Math.sqrt(sumSquares / timeData.length);

              if (rms > SPEECH_RMS_THRESHOLD) {
                speechDetected = true;
                silenceStartedAt = null;
                onSpeechActivityRef.current?.();
              } else if (enableVadAutoStop && speechDetected && rms <= SILENCE_RMS_THRESHOLD) {
                if (silenceStartedAt === null) {
                  silenceStartedAt = Date.now();
                } else if (Date.now() - silenceStartedAt >= VAD_SILENCE_STOP_MS) {
                  vadAutoStoppedRef.current = true;
                  stopRecording(false);
                }
              }
            }, 100);
          } catch {}
        }

        recorder.start();
        isRecordingRef.current = true;
        setIsRecording(true);
        return true;
      } catch {
        cleanupResources();
        onErrorRef.current?.(
          "Microphone permission denied or unavailable. You can type your response instead."
        );
        return false;
      }
    },
    [cleanupResources, stopRecording]
  );

  return useMemo(
    () => ({
      isRecording,
      isRecordingRef,
      recordingSeconds,
      activeStream,
      startRecording,
      stopRecording,
    }),
    [activeStream, isRecording, recordingSeconds, startRecording, stopRecording]
  );
}
