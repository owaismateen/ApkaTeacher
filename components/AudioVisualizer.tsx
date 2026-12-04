"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Mic } from "lucide-react";
import type { AccessibilityMode } from "@/types";

interface MicAudioVisualizerProps {
  stream: MediaStream | null;
  isRecording: boolean;
  recordingSeconds: number;
  mode: AccessibilityMode;
}

const BAR_COUNT = 20;
const IDLE_BARS = Array.from({ length: BAR_COUNT }, () => 0.1);

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function MicAudioVisualizer({
  stream,
  isRecording,
  recordingSeconds,
  mode,
}: MicAudioVisualizerProps) {
  const [bars, setBars] = useState<number[]>(IDLE_BARS);
  const [hasDetectedSpeech, setHasDetectedSpeech] = useState(false);
  const [isActiveSpeech, setIsActiveSpeech] = useState(false);

  useEffect(() => {
    if (!isRecording || !stream) {
      setBars(IDLE_BARS);
      setHasDetectedSpeech(false);
      setIsActiveSpeech(false);
      return;
    }

    if (typeof AudioContext === "undefined") {
      return;
    }

    const audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => {});
    }

    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.65;
    source.connect(analyser);

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const timeData = new Uint8Array(analyser.fftSize);
    let rafId = 0;
    let active = true;

    const tick = () => {
      if (!active) {
        return;
      }

      if (audioCtx.state === "suspended") {
        void audioCtx.resume().catch(() => {});
      }

      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);

      let sumSquares = 0;
      for (let i = 0; i < timeData.length; i++) {
        const centered = (timeData[i] - 128) / 128;
        sumSquares += centered * centered;
      }
      const rms = Math.sqrt(sumSquares / timeData.length);

      let maxFreq = 0;
      const nextBars = Array.from({ length: BAR_COUNT }, (_, idx) => {
        const binIndex = Math.min(freqData.length - 1, idx + 1);
        const val = freqData[binIndex] ?? 0;
        if (val > maxFreq) {
          maxFreq = val;
        }
        const boosted = val / 135 + rms * 1.4;
        return Math.max(0.1, Math.min(1, boosted));
      });

      setBars(nextBars);

      const speakingNow = rms > 0.015 || maxFreq > 26;
      setIsActiveSpeech(speakingNow);
      if (speakingNow) {
        setHasDetectedSpeech(true);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      active = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      try {
        source.disconnect();
      } catch {
        return;
      }
      try {
        analyser.disconnect();
      } catch {
        return;
      }
      void audioCtx.close().catch(() => {});
    };
  }, [isRecording, stream]);

  if (!isRecording) {
    return null;
  }

  const isLowVision = mode === "low-vision";
  const isDyslexia = mode === "dyslexia";
  const isVoice = mode === "voice";

  const barColor = isLowVision
    ? "#FFAE00"
    : isDyslexia
      ? isActiveSpeech
        ? "#047857"
        : "#B45309"
      : isActiveSpeech
        ? "#FFAE00"
        : "#FF8000";

  const showSilenceHint = recordingSeconds >= 3 && !hasDetectedSpeech;

  return (
    <div
      className={`w-full rounded-[25px] border-2 border-[#363636] p-4 ${
        isLowVision ? "border-4 border-[#FFAE00]" : ""
      }`}
      style={{
        backgroundColor: "#1A1A1A",
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
          <Mic className="h-4 w-4 animate-pulse" strokeWidth={2} />
          <span>Live Microphone</span>
        </span>
        <span
          className="rounded-[25px] border-2 border-[#363636] px-2.5 py-0.5 font-mono text-xs font-bold text-white"
          style={{
            backgroundColor: "#161616",
          }}
        >
          {formatTimer(recordingSeconds)}
        </span>
      </div>

      <div
        aria-hidden="true"
        className={`flex items-end justify-center gap-1 ${
          isVoice || isLowVision ? "h-16" : "h-14"
        }`}
      >
        {bars.map((level, idx) => (
          <span
            key={idx}
            className={`block h-full rounded-full ${
              isVoice || isLowVision ? "w-2 sm:w-2.5" : "w-1.5 sm:w-2"
            }`}
            style={{
              transform: `scaleY(${level.toFixed(3)})`,
              transformOrigin: "bottom",
              backgroundColor: barColor,
            }}
          />
        ))}
      </div>

      <div className="mt-3 flex items-center justify-center text-center">
        {hasDetectedSpeech ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-[25px] border-2 border-[#FFAE00] px-3 py-1 text-xs font-bold"
            style={{
              backgroundColor: "rgba(255, 174, 0, 0.15)",
              color: "#FFAE00",
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span>Voice detected — loud and clear</span>
          </span>
        ) : showSilenceHint ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-[25px] border-2 border-[#FF8000] px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: "rgba(255, 128, 0, 0.15)",
              color: "#FF8000",
            }}
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span>
              No voice detected yet — check your mic or speak a little louder
            </span>
          </span>
        ) : (
          <span className="text-xs text-[#A1A1AA]">
            Listening to your Urdu or English answer...
          </span>
        )}
      </div>
    </div>
  );
}

interface TtsSpeakingWaveProps {
  isSpeaking: boolean;
  mode: AccessibilityMode;
  compact?: boolean;
}

export function TtsSpeakingWave({
  isSpeaking,
  mode,
  compact = false,
}: TtsSpeakingWaveProps) {
  const isLowVision = mode === "low-vision";
  const isDyslexia = mode === "dyslexia";

  const standaloneColor = isLowVision
    ? "#FFAE00"
    : isDyslexia
      ? "#047857"
      : "#FFAE00";

  const delays = [0, 140, 280, 90, 210];

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none inline-flex items-center gap-0.5 ${
        compact ? "h-4" : "h-5"
      }`}
    >
      {delays.map((delay, idx) => (
        <span
          key={idx}
          className={`block w-1 rounded-full ${
            isSpeaking ? "animate-wave-bar h-full" : "h-1.5 opacity-45"
          }`}
          style={{
            backgroundColor: compact ? "currentColor" : standaloneColor,
            animationDelay: `${delay}ms`,
          }}
        />
      ))}
    </span>
  );
}
