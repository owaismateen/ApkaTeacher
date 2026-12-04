"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Database,
  Gauge,
  Loader2,
  Mic,
  PhoneCall,
  PhoneOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import {
  MicAudioVisualizer,
  TtsSpeakingWave,
} from "@/components/AudioVisualizer";
import {
  FocusGuardBanner,
  FocusGuardToggle,
} from "@/components/FocusGuardBanner";
import { useStudyFocusGuard } from "@/hooks/useStudyFocusGuard";
import { useVoiceRecorderVad } from "@/hooks/useVoiceRecorderVad";
import type {
  MasteryRecord,
  ScanLessonResult,
  TeacherEmotion,
  TtsPlaybackSpeed,
  VivaAgentResponse,
  VivaHistoryItem,
} from "@/types";

interface VivaTabProps {
  activeLesson: ScanLessonResult | null;
  autoStartSignal: number;
  onMasteryUpdated?: (record: MasteryRecord) => void;
}

const SPEED_OPTIONS: TtsPlaybackSpeed[] = [0.85, 1, 1.15];

export function VivaTab({
  activeLesson,
  autoStartSignal,
  onMasteryUpdated,
}: VivaTabProps) {
  const {
    mode,
    student,
    speakText,
    prefetchText,
    stopSpeaking,
    isSpeaking,
    ttsSpeed,
    setTtsSpeed,
    announce,
  } = useAccessibility();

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
  const [textAnswer, setTextAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [latestMastery, setLatestMastery] = useState<MasteryRecord | null>(null);
  const [questionNumber, setQuestionNumber] = useState(0);
  const [isRoundComplete, setIsRoundComplete] = useState(false);
  const [showRoman, setShowRoman] = useState(false);
  const [isLiveTalk, setIsLiveTalk] = useState(false);

  const lastAutoStartRef = useRef<number>(0);
  const liveTalkRef = useRef<boolean>(false);
  const isLoadingRef = useRef<boolean>(false);
  const isRoundCompleteRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const liveRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyRef = useRef<VivaHistoryItem[]>([]);
  const reportActivityRef = useRef<() => void>(() => {});
  const startRecordingRef = useRef<(vad: boolean) => Promise<boolean>>(
    async () => false
  );

  historyRef.current = history;
  isLoadingRef.current = isLoading;
  isRoundCompleteRef.current = isRoundComplete;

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

  const clearLiveTimer = useCallback(() => {
    if (liveRestartTimerRef.current) {
      clearTimeout(liveRestartTimerRef.current);
      liveRestartTimerRef.current = null;
    }
  }, []);

  const speakAndContinueLive = useCallback(
    async (
      text: string,
      emotion: TeacherEmotion = "encouraging",
      roundDone = false
    ) => {
      clearLiveTimer();
      await speakText(text, "ur", { emotion });
      if (
        mountedRef.current &&
        liveTalkRef.current &&
        !isLoadingRef.current &&
        !roundDone &&
        !isRoundCompleteRef.current
      ) {
        liveRestartTimerRef.current = setTimeout(() => {
          if (
            mountedRef.current &&
            liveTalkRef.current &&
            !isLoadingRef.current &&
            !isRoundCompleteRef.current
          ) {
            void startRecordingRef.current(true);
          }
        }, 600);
      } else if (roundDone && liveTalkRef.current) {
        liveTalkRef.current = false;
        setIsLiveTalk(false);
      }
    },
    [clearLiveTimer, speakText]
  );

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

      reportActivityRef.current();
      clearLiveTimer();
      setError(null);
      setIsLoading(true);
      isLoadingRef.current = true;
      stopSpeaking();

      const activeSubject = opts.overrideSubject || subject;
      const activeTopic = opts.overrideTopic || topicTitle;
      const activeContext = opts.overrideContext || topicContext;
      const baseHistory = opts.isInitialStart ? [] : historyRef.current;

      try {
        const res = await fetch("/api/viva-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: student.id,
            studentName: student.name,
            sessionId: activeLesson?.sessionId,
            board: student.board || "General",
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

        if (data.replyUrdu) {
          prefetchText(data.replyUrdu, "ur", { emotion: data.emotion });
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
          emotion: data.emotion,
          toolExecuted: data.toolExecuted,
          updatedMastery: data.updatedMastery,
          timestamp: nowIso,
        });

        setHistory(nextHistory);
        setQuestionNumber(data.questionNumber);
        setIsRoundComplete(data.isRoundComplete);
        isRoundCompleteRef.current = data.isRoundComplete;

        if (data.toolExecuted && data.updatedMastery) {
          setLatestMastery(data.updatedMastery);
          onMasteryUpdated?.(data.updatedMastery);
          announce(
            `Mastery updated to ${data.updatedMastery.mastery_score} percent.`
          );
        } else {
          announce(data.replyEnglish);
        }

        setIsLoading(false);
        isLoadingRef.current = false;

        void speakAndContinueLive(
          data.replyUrdu,
          data.emotion,
          data.isRoundComplete
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to run viva turn.";
        setError(msg);
        announce(`Error: ${msg}`);
        setIsLoading(false);
        isLoadingRef.current = false;
        if (liveTalkRef.current) {
          liveTalkRef.current = false;
          setIsLiveTalk(false);
        }
      }
    },
    [
      activeLesson?.sessionId,
      announce,
      clearLiveTimer,
      onMasteryUpdated,
      prefetchText,
      speakAndContinueLive,
      stopSpeaking,
      student,
      subject,
      topicContext,
      topicTitle,
    ]
  );

  const recorder = useVoiceRecorderVad({
    onAudioReady: async (audioBase64, audioMimeType) => {
      await sendVivaTurn({ audioBase64, audioMimeType });
    },
    onSpeechActivity: () => {
      reportActivityRef.current();
    },
    onTooShort: (wasVad) => {
      if (wasVad && liveTalkRef.current && mountedRef.current) {
        liveRestartTimerRef.current = setTimeout(() => {
          if (
            mountedRef.current &&
            liveTalkRef.current &&
            !isLoadingRef.current &&
            !isRoundCompleteRef.current
          ) {
            void startRecordingRef.current(true);
          }
        }, 400);
        return;
      }
      setError("Recording was too short. Please speak clearly and try again.");
    },
    onError: (msg) => {
      setError(msg);
      liveTalkRef.current = false;
      setIsLiveTalk(false);
    },
  });

  startRecordingRef.current = recorder.startRecording;
  const recorderStop = recorder.stopRecording;
  const recorderStart = recorder.startRecording;
  const isRecorderRecording = recorder.isRecording;

  const focusGuard = useStudyFocusGuard({
    isActive: history.length > 0 || isLiveTalk,
    isBusy: isLoading,
    isTeacherSpeaking: isSpeaking,
    turnKey: `${history.length}-${questionNumber}`,
    speakAlert: (alertText, emotion) =>
      speakAndContinueLive(alertText, emotion, false),
    prefetchAlert: (alertText, emotion) =>
      prefetchText(alertText, "ur", { emotion }),
    onBeforeAlertSpeak: () => {
      if (recorder.isRecordingRef.current) {
        recorderStop(true);
      }
    },
  });

  reportActivityRef.current = focusGuard.reportActivity;

  const stopLiveMode = useCallback(() => {
    liveTalkRef.current = false;
    setIsLiveTalk((prev) => (prev ? false : prev));
    clearLiveTimer();
    recorderStop(true);
    stopSpeaking();
  }, [clearLiveTimer, recorderStop, stopSpeaking]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      liveTalkRef.current = false;
      clearLiveTimer();
      stopSpeaking();
    };
  }, [clearLiveTimer, stopSpeaking]);

  const startNewRound = useCallback(
    (overrideLesson?: ScanLessonResult | null) => {
      clearLiveTimer();
      recorderStop(true);
      setHistory([]);
      setLatestMastery(null);
      setQuestionNumber(1);
      setIsRoundComplete(false);
      isRoundCompleteRef.current = false;
      void sendVivaTurn({
        isInitialStart: true,
        overrideSubject: overrideLesson?.subject,
        overrideTopic: overrideLesson?.topicTitle,
        overrideContext: overrideLesson?.explanationEnglish,
      });
    },
    [clearLiveTimer, recorderStop, sendVivaTurn]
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

  const toggleLiveMode = async () => {
    if (isLiveTalk) {
      stopLiveMode();
      return;
    }
    if (isLoading) {
      return;
    }
    setError(null);
    clearLiveTimer();
    stopSpeaking();
    liveTalkRef.current = true;
    setIsLiveTalk(true);
    announce("Live Talk Mode enabled for Spoken Urdu Viva.");

    if (history.length === 0 || isRoundComplete) {
      startNewRound();
      return;
    }

    const started = await recorder.startRecording(true);
    if (!started) {
      liveTalkRef.current = false;
      setIsLiveTalk(false);
    }
  };

  const handleInterruptTeacher = () => {
    clearLiveTimer();
    stopSpeaking();
    if (liveTalkRef.current && !isLoading && !isRoundComplete) {
      liveRestartTimerRef.current = setTimeout(() => {
        if (
          mountedRef.current &&
          liveTalkRef.current &&
          !isLoadingRef.current &&
          !isRoundCompleteRef.current
        ) {
          void recorder.startRecording(true);
        }
      }, 250);
    }
  };

  const handleManualMicToggle = () => {
    if (recorder.isRecording) {
      recorder.stopRecording(false);
    } else {
      clearLiveTimer();
      stopSpeaking();
      void recorder.startRecording(liveTalkRef.current);
      announce("Recording your spoken Urdu answer. Tap Stop when finished.");
    }
  };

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
        } else if (isRecorderRecording) {
          recorderStop(false);
        } else if (!isLoading) {
          clearLiveTimer();
          stopSpeaking();
          void recorderStart(liveTalkRef.current);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    clearLiveTimer,
    history.length,
    isLoading,
    isRecorderRecording,
    isVoice,
    recorderStart,
    recorderStop,
    startNewRound,
    stopSpeaking,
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

  const liveStatusText = recorder.isRecording
    ? "Listening..."
    : isLoading
      ? "Teacher is thinking..."
      : isSpeaking
        ? "Teacher is speaking..."
        : "Hands-free ready";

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
            <FocusGuardToggle
              enabled={focusGuard.guardEnabled}
              onToggle={focusGuard.toggleGuard}
            />

            <button
              type="button"
              disabled={isLoading && !isLiveTalk}
              onClick={() => void toggleLiveMode()}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:opacity-60"
              style={{
                backgroundColor: isLiveTalk ? "#EF4444" : "var(--app-accent)",
                color: isLiveTalk ? "#FFFFFF" : "#09090B",
              }}
            >
              {isLiveTalk ? (
                <>
                  <PhoneOff className="h-3.5 w-3.5" />
                  <span>Stop Live Mode</span>
                </>
              ) : (
                <>
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span>Live Talk Mode (Hands-Free)</span>
                </>
              )}
            </button>

            <div
              className="inline-flex items-center gap-1 rounded-xl border p-1"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
              }}
            >
              <Gauge
                className="ml-1.5 h-3.5 w-3.5"
                style={{ color: "var(--app-muted)" }}
              />
              {SPEED_OPTIONS.map((spd) => {
                const active = ttsSpeed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setTtsSpeed(spd)}
                    aria-pressed={active}
                    className="rounded-lg px-2 py-1 text-xs font-bold transition"
                    style={{
                      backgroundColor: active
                        ? "var(--app-accent)"
                        : "transparent",
                      color: active ? "#09090B" : "var(--app-text)",
                    }}
                  >
                    {spd}x
                  </button>
                );
              })}
            </div>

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

        {isLiveTalk && (
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-accent)",
            }}
          >
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
              <span className="text-xs font-bold sm:text-sm">
                Live Call Active — {liveStatusText}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {recorder.isRecording && (
                <button
                  type="button"
                  onClick={() => recorder.stopRecording(false)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
                  style={{
                    backgroundColor: "var(--app-accent)",
                    color: "#09090B",
                  }}
                >
                  <Send className="h-3 w-3" />
                  <span>Send Now</span>
                </button>
              )}
              {isSpeaking && (
                <button
                  type="button"
                  onClick={handleInterruptTeacher}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/60 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300"
                >
                  <VolumeX className="h-3 w-3" />
                  <span>Interrupt / Stop Teacher</span>
                </button>
              )}
            </div>
          </div>
        )}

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

      <FocusGuardBanner
        alert={focusGuard.activeAlert}
        onDismiss={focusGuard.dismissAlert}
      />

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
            <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => startNewRound()}
                disabled={isLoading}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-bold transition disabled:opacity-60 ${
                  isLowVision || isVoice ? "min-h-[60px] text-lg" : ""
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

              <button
                type="button"
                onClick={() => void toggleLiveMode()}
                disabled={isLoading}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-6 py-3.5 font-bold transition disabled:opacity-60 ${
                  isLowVision || isVoice ? "min-h-[60px] text-lg" : ""
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-accent-secondary)",
                  color: "var(--app-accent-secondary)",
                }}
              >
                <PhoneCall className="h-5 w-5" />
                <span>Start Live Talk (Hands-Free)</span>
              </button>
            </div>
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
                              : void speakText(item.textUrdu || "", "ur", {
                                  emotion: item.emotion || "encouraging",
                                })
                          }
                          aria-label="Play Urdu Reply"
                          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                          style={{ borderColor: "var(--app-border)" }}
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>{isSpeaking ? "Pause" : "Listen"}</span>
                          <TtsSpeakingWave
                            isSpeaking={isSpeaking}
                            mode={mode}
                            compact
                          />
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
            <MicAudioVisualizer
              stream={recorder.activeStream}
              isRecording={recorder.isRecording}
              recordingSeconds={recorder.recordingSeconds}
              mode={mode}
            />

            <button
              type="button"
              disabled={isLoading}
              onClick={handleManualMicToggle}
              className={`flex w-full items-center justify-center gap-3 rounded-2xl px-6 py-4 font-bold transition disabled:opacity-60 ${
                isLowVision || isVoice ? "min-h-[68px] text-xl" : "text-base"
              }`}
              style={{
                backgroundColor: recorder.isRecording
                  ? "#EF4444"
                  : "var(--app-accent)",
                color: recorder.isRecording ? "#FFFFFF" : "#09090B",
              }}
            >
              {recorder.isRecording ? (
                <>
                  <Square className="h-5 w-5 fill-current" />
                  <span>Send Now &amp; Submit Answer</span>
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
                onChange={(e) => {
                  setTextAnswer(e.target.value);
                  focusGuard.reportActivity();
                }}
                disabled={isLoading || recorder.isRecording}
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
                disabled={isLoading || recorder.isRecording || !textAnswer.trim()}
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
