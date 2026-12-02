"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Database,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import type {
  MasteryRecord,
  ScanLessonResult,
  VivaAgentResponse,
  VivaHistoryItem,
} from "@/types";

interface VivaTabProps {
  activeLesson: ScanLessonResult | null;
  autoStartSignal: number;
  onMasteryUpdated?: (record: MasteryRecord) => void;
}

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

export function VivaTab({
  activeLesson,
  autoStartSignal,
  onMasteryUpdated,
}: VivaTabProps) {
  const { mode, student, speakText, stopSpeaking, isSpeaking, announce } =
    useAccessibility();

  const [subject, setSubject] = useState(activeLesson?.subject || "Physics");
  const [topicTitle, setTopicTitle] = useState(
    activeLesson?.topicTitle || "Ohm's Law & Electrical Resistance"
  );
  const [topicContext, setTopicContext] = useState(
    activeLesson?.explanationEnglish ||
      "Ohm's Law states V = IR at constant temperature in a metallic conductor."
  );

  const [history, setHistory] = useState<VivaHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveLevels, setWaveLevels] = useState<number[]>([
    0.25, 0.4, 0.65, 0.5, 0.75, 0.45, 0.3,
  ]);
  const [textAnswer, setTextAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [latestMastery, setLatestMastery] = useState<MasteryRecord | null>(null);
  const [questionNumber, setQuestionNumber] = useState(0);
  const [isRoundComplete, setIsRoundComplete] = useState(false);
  const [showRoman, setShowRoman] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastAutoStartRef = useRef<number>(0);

  const isLowVision = mode === "low-vision";
  const isVoice = mode === "voice";
  const isDyslexia = mode === "dyslexia";

  useEffect(() => {
    if (activeLesson) {
      setSubject(activeLesson.subject);
      setTopicTitle(activeLesson.topicTitle);
      setTopicContext(activeLesson.explanationEnglish);
    }
  }, [activeLesson]);

  const cleanupRecordingResources = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setWaveLevels([0.25, 0.4, 0.65, 0.5, 0.75, 0.45, 0.3]);
  }, []);

  useEffect(() => {
    return () => {
      cleanupRecordingResources();
    };
  }, [cleanupRecordingResources]);

  const sendVivaTurn = useCallback(
    async (opts: {
      audioBase64?: string;
      audioMimeType?: string;
      userText?: string;
      isInitialStart?: boolean;
      overrideSubject?: string;
      overrideTopic?: string;
      overrideContext?: string;
    }) => {
      if (!student) {
        return;
      }

      setError(null);
      setIsLoading(true);
      stopSpeaking();

      const activeSubject = opts.overrideSubject || subject;
      const activeTopic = opts.overrideTopic || topicTitle;
      const activeContext = opts.overrideContext || topicContext;
      const baseHistory = opts.isInitialStart ? [] : history;

      try {
        const res = await fetch("/api/viva-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: student.id,
            studentName: student.name,
            sessionId: activeLesson?.sessionId,
            board: student.board,
            grade: student.grade,
            subject: activeSubject,
            topicTitle: activeTopic,
            topicContext: activeContext,
            conversationHistory: baseHistory,
            audioBase64: opts.audioBase64,
            audioMimeType: opts.audioMimeType,
            userText: opts.userText,
          }),
        });

        const data = (await res.json()) as VivaAgentResponse & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Viva agent failed to respond.");
        }

        const nowIso = new Date().toISOString();
        const nextHistory: VivaHistoryItem[] = [...baseHistory];

        if (!opts.isInitialStart) {
          const studentDisplay =
            data.transcript || opts.userText || "Spoken Urdu Answer";
          nextHistory.push({
            role: "user",
            text: studentDisplay,
            transcript: studentDisplay,
            timestamp: nowIso,
          });
        }

        nextHistory.push({
          role: "model",
          text: `${data.replyUrdu}\n(${data.replyEnglish})`,
          textUrdu: data.replyUrdu,
          textEnglish: data.replyEnglish,
          toolExecuted: data.toolExecuted,
          updatedMastery: data.updatedMastery,
          timestamp: nowIso,
        });

        setHistory(nextHistory);
        setQuestionNumber(data.questionNumber);
        setIsRoundComplete(data.isRoundComplete);

        if (data.toolExecuted && data.updatedMastery) {
          setLatestMastery(data.updatedMastery);
          onMasteryUpdated?.(data.updatedMastery);
          announce(
            `Mastery updated to ${data.updatedMastery.mastery_score} percent.`
          );
        } else {
          announce(data.replyEnglish);
        }

        void speakText(data.replyUrdu, "ur");
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to run viva turn.";
        setError(msg);
        announce(`Error: ${msg}`);
      } finally {
        setIsLoading(false);
      }
    },
    [
      activeLesson?.sessionId,
      announce,
      history,
      onMasteryUpdated,
      speakText,
      stopSpeaking,
      student,
      subject,
      topicContext,
      topicTitle,
    ]
  );

  const startNewRound = useCallback(
    (overrideLesson?: ScanLessonResult | null) => {
      setHistory([]);
      setLatestMastery(null);
      setQuestionNumber(1);
      setIsRoundComplete(false);
      void sendVivaTurn({
        isInitialStart: true,
        overrideSubject: overrideLesson?.subject,
        overrideTopic: overrideLesson?.topicTitle,
        overrideContext: overrideLesson?.explanationEnglish,
      });
    },
    [sendVivaTurn]
  );

  useEffect(() => {
    if (
      autoStartSignal > 0 &&
      autoStartSignal !== lastAutoStartRef.current &&
      activeLesson
    ) {
      lastAutoStartRef.current = autoStartSignal;
      startNewRound(activeLesson);
    }
  }, [activeLesson, autoStartSignal, startNewRound]);

  const stopRecording = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    if (isLoading) {
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "Microphone recording is not supported in this browser. Please type your answer below."
      );
      return;
    }

    try {
      stopSpeaking();
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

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
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        cleanupRecordingResources();

        if (blob.size < 400) {
          setError("Recording was too short. Please speak clearly and try again.");
          return;
        }

        try {
          const base64 = await blobToBase64(blob);
          const cleanMime = finalMime.split(";")[0] || "audio/webm";
          await sendVivaTurn({
            audioBase64: base64,
            audioMimeType: cleanMime,
          });
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Audio processing failed."
          );
        }
      };

      if (typeof AudioContext !== "undefined") {
        const audioCtx = new AudioContext();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 32;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateWave = () => {
          analyser.getByteFrequencyData(dataArray);
          const bars = Array.from({ length: 7 }, (_, i) => {
            const val = dataArray[i % dataArray.length] ?? 0;
            return Math.max(0.18, Math.min(1, val / 180));
          });
          setWaveLevels(bars);
          animFrameRef.current = requestAnimationFrame(updateWave);
        };
        animFrameRef.current = requestAnimationFrame(updateWave);
      }

      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      recorder.start();
      setIsRecording(true);
      announce("Recording your spoken Urdu answer. Tap Stop when finished.");
    } catch {
      cleanupRecordingResources();
      setError(
        "Microphone permission denied or unavailable. You can type your answer below."
      );
    }
  }, [
    announce,
    cleanupRecordingResources,
    isLoading,
    sendVivaTurn,
    stopSpeaking,
  ]);

  useEffect(() => {
    if (!isVoice) {
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        if (history.length === 0 && !isLoading) {
          startNewRound();
        } else if (isRecording) {
          stopRecording();
        } else if (!isLoading) {
          void startRecording();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    history.length,
    isLoading,
    isRecording,
    isVoice,
    startNewRound,
    startRecording,
    stopRecording,
  ]);

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textAnswer.trim();
    if (!clean || isLoading) {
      return;
    }
    setTextAnswer("");
    void sendVivaTurn({ userText: clean });
  };

  const cardClass = `rounded-2xl p-4 sm:p-5 ${
    isLowVision ? "border-4 border-[#FACC15]" : "border"
  }`;

  return (
    <div className="space-y-5">
      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-3 py-0.5 text-xs font-bold uppercase"
                style={{
                  backgroundColor: "var(--app-accent)",
                  color: "#09090B",
                }}
              >
                {subject}
              </span>
              {questionNumber > 0 && (
                <span
                  className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    borderColor: "var(--app-border)",
                    color: "var(--app-muted)",
                  }}
                >
                  Question {Math.min(4, questionNumber)} / 4
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-lg font-bold sm:text-xl">
              Urdu Oral Viva: {topicTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRoman((prev) => !prev)}
              className="rounded-xl border px-3 py-2 text-xs font-semibold"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              {showRoman ? "Hide English" : "Show English"}
            </button>

            <button
              type="button"
              onClick={() => startNewRound()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:opacity-60 sm:text-sm"
              style={{
                backgroundColor: "var(--app-accent-secondary)",
                color: "#09090B",
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{history.length === 0 ? "Start Viva" : "Restart Round"}</span>
            </button>
          </div>
        </div>

        {history.length === 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="viva-subject"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--app-muted)" }}
              >
                Subject
              </label>
              <input
                id="viva-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              />
            </div>
            <div>
              <label
                htmlFor="viva-topic"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--app-muted)" }}
              >
                Topic Title
              </label>
              <input
                id="viva-topic"
                type="text"
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              />
            </div>
          </div>
        )}
      </section>

      {latestMastery && (
        <section
          aria-live="polite"
          className="rounded-2xl border-2 border-emerald-500 bg-emerald-500/10 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-emerald-400" />
              <span className="text-sm font-bold text-emerald-300">
                Autonomous Agent Action: update_mastery_tracker
              </span>
            </div>
            <span className="rounded-full bg-emerald-500 px-3 py-0.5 text-xs font-bold text-zinc-950">
              Mastery Score: {latestMastery.mastery_score}%
            </span>
          </div>

          {latestMastery.weak_concepts.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-amber-300">
                Weak Concepts Logged:
              </span>
              {latestMastery.weak_concepts.map((concept) => (
                <span
                  key={concept}
                  className="rounded-md border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-200"
                >
                  {concept}
                </span>
              ))}
            </div>
          )}

          {latestMastery.revision_notes && (
            <p className="mt-2 text-xs text-emerald-100/90 sm:text-sm">
              Revision Note: {latestMastery.revision_notes}
            </p>
          )}
        </section>
      )}

      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        {history.length === 0 ? (
          <div className="py-6 text-center">
            <Sparkles
              className="mx-auto h-9 w-9"
              style={{ color: "var(--app-accent)" }}
            />
            <h3 className="mt-3 text-base font-bold sm:text-lg">
              Assalam-o-Alaikum {student?.name}! Ready for your Spoken Urdu Viva?
            </h3>
            <p
              className="mx-auto mt-1 max-w-md text-sm"
              style={{ color: "var(--app-muted)" }}
            >
              Aapka Teacher will ask conceptual questions in friendly Urdu,
              listen to your voice answer, and update your Mastery Tracker
              automatically.
            </p>
            <button
              type="button"
              onClick={() => startNewRound()}
              disabled={isLoading}
              className={`mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-bold transition disabled:opacity-60 ${
                isLowVision || isVoice ? "min-h-[60px] w-full text-lg" : ""
              }`}
              style={{
                backgroundColor: "var(--app-accent)",
                color: "#09090B",
              }}
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Starting Viva...</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-5 w-5" />
                  <span>Start Spoken Urdu Viva</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {history.map((item, idx) => {
              const isModel = item.role === "model";
              return (
                <div
                  key={`${item.timestamp}-${idx}`}
                  className={`rounded-2xl border p-4 ${
                    isModel ? "" : "ml-auto max-w-[90%]"
                  }`}
                  style={{
                    backgroundColor: isModel
                      ? "var(--app-card-elevated)"
                      : "var(--app-bg)",
                    borderColor: isModel
                      ? "var(--app-accent)"
                      : "var(--app-border)",
                  }}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-bold uppercase tracking-wider"
                      style={{
                        color: isModel
                          ? "var(--app-accent)"
                          : "var(--app-accent-secondary)",
                      }}
                    >
                      {isModel ? "Aapka Teacher" : "You (Student)"}
                    </span>

                    <div className="flex items-center gap-2">
                      {item.toolExecuted && item.updatedMastery && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                          Mastery Saved ({item.updatedMastery.mastery_score}%)
                        </span>
                      )}

                      {isModel && item.textUrdu && (
                        <button
                          type="button"
                          onClick={() =>
                            isSpeaking
                              ? stopSpeaking()
                              : void speakText(item.textUrdu || "", "ur")
                          }
                          aria-label="Play Urdu Reply"
                          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold"
                          style={{ borderColor: "var(--app-border)" }}
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>Listen</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isModel ? (
                    <div className="space-y-2">
                      <p
                        dir="rtl"
                        className={`urdu-text text-right ${
                          isDyslexia
                            ? "text-lg leading-loose tracking-wide"
                            : "text-base sm:text-lg"
                        }`}
                      >
                        {item.textUrdu}
                      </p>
                      {(showRoman || isDyslexia) && item.textEnglish && (
                        <p
                          className="border-t pt-2 text-xs sm:text-sm"
                          style={{
                            borderColor: "var(--app-border)",
                            color: "var(--app-muted)",
                          }}
                        >
                          {item.textEnglish}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm sm:text-base">{item.transcript || item.text}</p>
                  )}
                </div>
              );
            })}

            {isLoading && (
              <div
                className="flex items-center gap-2.5 rounded-xl border p-3.5"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <Loader2
                  className="h-4 w-4 animate-spin"
                  style={{ color: "var(--app-accent)" }}
                />
                <span className="text-sm">
                  Listening, evaluating concept, and updating mastery...
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section
          className={cardClass}
          style={{
            backgroundColor: "var(--app-card)",
            borderColor: "var(--app-border)",
          }}
        >
          {isRoundComplete && (
            <div className="mb-3 rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-300">
              Viva round complete! You can continue practicing or check your
              Mastery Dashboard.
            </div>
          )}

          {isVoice && (
            <p
              className="mb-3 text-center text-xs font-bold uppercase tracking-wider"
              style={{ color: "var(--app-accent)" }}
            >
              Voice Shortcut: Press Spacebar to Start or Stop Recording
            </p>
          )}

          <div className="flex flex-col items-center gap-3">
            {isRecording && (
              <div className="flex h-10 items-center justify-center gap-1.5">
                {waveLevels.map((level, idx) => (
                  <span
                    key={idx}
                    className="w-2 rounded-full transition-all duration-75"
                    style={{
                      height: `${Math.round(level * 38)}px`,
                      backgroundColor: "var(--app-accent)",
                    }}
                  />
                ))}
                <span className="ml-2 text-xs font-mono font-bold text-red-400">
                  REC 0:{recordingSeconds.toString().padStart(2, "0")}
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={isLoading}
              onClick={isRecording ? stopRecording : () => void startRecording()}
              className={`flex w-full items-center justify-center gap-3 rounded-2xl px-6 py-4 font-bold transition disabled:opacity-60 ${
                isLowVision || isVoice ? "min-h-[68px] text-xl" : "text-base"
              }`}
              style={{
                backgroundColor: isRecording ? "#EF4444" : "var(--app-accent)",
                color: isRecording ? "#FFFFFF" : "#09090B",
              }}
            >
              {isRecording ? (
                <>
                  <Square className="h-5 w-5 fill-current" />
                  <span>Stop & Submit Urdu Answer</span>
                </>
              ) : (
                <>
                  <Mic className="h-5 w-5" />
                  <span>Tap to Speak Answer (Urdu / English)</span>
                </>
              )}
            </button>

            <form onSubmit={handleTextSubmit} className="flex w-full gap-2">
              <input
                type="text"
                value={textAnswer}
                onChange={(e) => setTextAnswer(e.target.value)}
                disabled={isLoading || isRecording}
                placeholder="Or type your Urdu / English answer..."
                className={`flex-1 rounded-xl border px-4 py-3 text-sm outline-none ${
                  isLowVision ? "border-2 text-lg min-h-[54px]" : ""
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              />
              <button
                type="submit"
                disabled={isLoading || isRecording || !textAnswer.trim()}
                aria-label="Send Answer"
                className={`inline-flex items-center justify-center rounded-xl px-4 py-3 font-bold transition disabled:opacity-50 ${
                  isLowVision ? "min-h-[54px]" : ""
                }`}
                style={{
                  backgroundColor: "var(--app-accent-secondary)",
                  color: "#09090B",
                }}
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-red-500/60 bg-red-500/10 px-4 py-2.5 text-sm text-red-400"
            >
              {error}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
