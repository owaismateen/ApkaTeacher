"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Database,
  Gauge,
  Languages,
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
import { audioController } from "@/lib/audioController";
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
    onTranscriptReady: async (transcript) => {
      await sendVivaTurn({ userText: transcript });
    },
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
    audioController.stop();
    stopSpeaking();
  }, [clearLiveTimer, recorderStop, stopSpeaking]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      liveTalkRef.current = false;
      clearLiveTimer();
      audioController.stop();
      stopSpeaking();
    };
  }, [clearLiveTimer, stopSpeaking]);

  const startNewRound = useCallback(
    (overrideLesson?: ScanLessonResult | null) => {
      clearLiveTimer();
      recorderStop(true);
      audioController.stop();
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
    audioController.stop();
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
      audioController.stop();
      stopSpeaking();
      void recorder.startRecording(liveTalkRef.current);
      announce("Recording your spoken Urdu answer. Tap Stop when finished.");
    }
  };

  useEffect(() => {
    if (!isVoice && !isSpeaking) {
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        if (target && target.tagName === "BUTTON") {
          target.blur();
        }
        if (isSpeaking && !isRecorderRecording) {
          clearLiveTimer();
          audioController.stop();
          stopSpeaking();
          return;
        }
        if (!isVoice) {
          return;
        }
        if (history.length === 0 && !isLoading) {
          startNewRound();
        } else if (isRecorderRecording) {
          recorderStop(false);
        } else if (!isLoading) {
          clearLiveTimer();
          audioController.stop();
          stopSpeaking();
          void recorderStart(liveTalkRef.current);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    clearLiveTimer,
    history.length,
    isLoading,
    isRecorderRecording,
    isSpeaking,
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

  const cardClass = "rounded-[25px] border-2 p-4 sm:p-5";

  return (
    <div className="space-y-5" style={{ color: "var(--app-text)" }}>
      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-3 py-0.5 text-xs font-bold uppercase text-[#101010]">
                {subject}
              </span>
              {questionNumber > 0 && (
                <span
                  className="whitespace-nowrap rounded-[25px] border-2 px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  Question {Math.min(4, questionNumber)} / 4
                </span>
              )}
            </div>
            <h2
              className="mt-1.5 truncate font-heading text-lg font-bold sm:text-xl"
              style={{ color: "var(--app-text)" }}
            >
              {topicTitle}
            </h2>
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            <FocusGuardToggle
              enabled={focusGuard.guardEnabled}
              onToggle={focusGuard.toggleGuard}
            />

            <button
              type="button"
              onClick={() =>
                recorder.setSpeechLang((prev) =>
                  prev === "ur-PK" ? "en-US" : "ur-PK"
                )
              }
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FFAE00]"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              <Languages className="h-4 w-4 text-[#FFAE00]" strokeWidth={2} />
              <span>
                {recorder.speechLang === "ur-PK" ? "Mic: Urdu" : "Mic: English"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowRoman((prev) => !prev)}
              className="inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition"
              style={{
                backgroundColor: showRoman
                  ? "#FFAE00"
                  : "var(--app-card-elevated)",
                borderColor: showRoman ? "#FFAE00" : "var(--app-border)",
                color: showRoman ? "#101010" : "var(--app-text)",
              }}
            >
              {showRoman ? "English: On" : "English"}
            </button>

            <div
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[25px] border-2 px-2"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
              }}
            >
              <Gauge
                className="ml-1 h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--app-muted)" }}
                strokeWidth={2}
              />
              {SPEED_OPTIONS.map((spd) => {
                const active = ttsSpeed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setTtsSpeed(spd)}
                    aria-pressed={active}
                    className="whitespace-nowrap rounded-[18px] px-2.5 py-1 text-xs font-bold transition"
                    style={{
                      backgroundColor: active ? "#FFAE00" : "transparent",
                      color: active ? "#101010" : "var(--app-text)",
                    }}
                  >
                    {spd}x
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {isLiveTalk && (
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[25px] border-2 border-[#FFAE00] px-3.5 py-2.5"
            style={{ backgroundColor: "var(--app-card-elevated)" }}
          >
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#FFAE00]" />
              <span
                className="text-xs font-bold sm:text-sm"
                style={{ color: "var(--app-text)" }}
              >
                Live Call Active — {liveStatusText}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {recorder.isRecording && (
                <button
                  type="button"
                  onClick={() => recorder.stopRecording(false)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-2.5 py-1 font-heading text-xs font-bold text-[#101010]"
                >
                  <Send className="h-3 w-3" strokeWidth={2} />
                  <span>Send Now</span>
                </button>
              )}
              {isSpeaking && (
                <button
                  type="button"
                  onClick={handleInterruptTeacher}
                  className="relative z-20 inline-flex items-center gap-1 whitespace-nowrap rounded-[25px] border-2 border-[#FF8000] bg-[#FF8000]/15 px-2.5 py-1 font-heading text-xs font-bold"
                  style={{ color: "var(--app-text)" }}
                >
                  <VolumeX className="h-3 w-3" strokeWidth={2} />
                  <span>Interrupt Teacher</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void toggleLiveMode()}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-[25px] border-2 border-red-500 bg-red-600 px-2.5 py-1 font-heading text-xs font-bold text-white"
              >
                <PhoneOff className="h-3 w-3" strokeWidth={2} />
                <span>Stop Live Mode</span>
              </button>
            </div>
          </div>
        )}

        {history.length === 0 && (
          <div
            className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2"
            style={{ borderColor: "var(--app-border)" }}
          >
            <div>
              <label
                htmlFor="viva-subject"
                className="mb-1.5 block text-xs font-medium"
                style={{ color: "var(--app-muted)" }}
              >
                Subject
              </label>
              <input
                id="viva-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-[25px] border-2 px-4 py-2.5 text-sm outline-none transition-colors focus:border-[#FFAE00]"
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
                className="mb-1.5 block text-xs font-medium"
                style={{ color: "var(--app-muted)" }}
              >
                Topic Title
              </label>
              <input
                id="viva-topic"
                type="text"
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                className="w-full rounded-[25px] border-2 px-4 py-2.5 text-sm outline-none transition-colors focus:border-[#FFAE00]"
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
          className="rounded-[25px] border-2 p-4"
          style={{
            backgroundColor: "var(--app-card)",
            borderColor: "var(--app-border)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-[#FFAE00]" strokeWidth={2} />
              <span
                className="text-sm font-bold"
                style={{ color: "var(--app-text)" }}
              >
                Autonomous Agent Action: update_mastery_tracker
              </span>
            </div>
            <span className="rounded-[25px] bg-[#FFAE00] px-3 py-0.5 text-xs font-bold text-[#101010]">
              Mastery Score: {latestMastery.mastery_score}%
            </span>
          </div>

          {latestMastery.weak_concepts.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-[#FFAE00]">
                Weak Concepts Logged:
              </span>
              {latestMastery.weak_concepts.map((concept) => (
                <span
                  key={concept}
                  className="rounded-[25px] border-2 px-2.5 py-0.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  {concept}
                </span>
              ))}
            </div>
          )}

          {latestMastery.revision_notes && (
            <p
              className="mt-2 text-xs sm:text-sm"
              style={{ color: "var(--app-text)" }}
            >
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
          <div className="px-4 py-10 text-center">
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] border-2 text-[#FFAE00]"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
              }}
            >
              <Sparkles className="h-6 w-6" strokeWidth={2} />
            </div>
            <h3
              className="mt-4 font-heading text-lg font-bold sm:text-xl"
              style={{ color: "var(--app-text)" }}
            >
              Assalam-o-Alaikum {student?.name}! Ready for your Spoken Urdu Viva?
            </h3>
            <p
              className="mx-auto mt-2 max-w-md text-sm leading-relaxed"
              style={{ color: "var(--app-muted)" }}
            >
              Aapka Teacher will ask conceptual questions in friendly Urdu,
              listen to your voice answer, and update your Mastery Tracker
              automatically.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => startNewRound()}
                disabled={isLoading}
                className={`inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-5 py-3 font-heading text-sm font-bold text-[#101010] transition hover:bg-[#FF8000] disabled:opacity-60 sm:w-auto sm:px-6 sm:text-base ${
                  isLowVision || isVoice ? "min-h-[60px] text-lg" : ""
                }`}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin shrink-0" strokeWidth={2} />
                    <span>Starting Viva...</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-5 w-5 shrink-0" strokeWidth={2} />
                    <span>Start Spoken Urdu Viva</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void toggleLiveMode()}
                disabled={isLoading}
                className={`inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[25px] border-2 px-5 py-3 font-heading text-sm font-bold transition hover:border-[#FFAE00] disabled:opacity-60 sm:w-auto sm:px-6 sm:text-base ${
                  isLowVision || isVoice ? "min-h-[60px] text-lg" : ""
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <PhoneCall className="h-5 w-5 shrink-0 text-[#FFAE00]" strokeWidth={2} />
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
                  className={`rounded-[25px] border-2 p-4 ${
                    isModel ? "" : "ml-auto max-w-[90%]"
                  }`}
                  style={{
                    backgroundColor: isModel
                      ? "var(--app-card-elevated)"
                      : "var(--app-bg)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span
                      className="font-heading text-xs font-bold uppercase tracking-wider"
                      style={{
                        color: isModel ? "#FFAE00" : "#FF8000",
                      }}
                    >
                      {isModel ? "Aapka Teacher" : "You (Student)"}
                    </span>

                    <div className="flex items-center gap-2">
                      {item.toolExecuted && item.updatedMastery && (
                        <span
                          className="inline-flex items-center gap-1 rounded-[25px] border-2 px-2.5 py-0.5 text-[11px] font-bold text-[#FFAE00]"
                          style={{
                            backgroundColor: "var(--app-card-elevated)",
                            borderColor: "var(--app-border)",
                          }}
                        >
                          <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                          Mastery Saved ({item.updatedMastery.mastery_score}%)
                        </span>
                      )}

                      {isModel && item.textUrdu && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isSpeaking) {
                              audioController.stop();
                              stopSpeaking();
                            } else {
                              void speakText(item.textUrdu || "", "ur", {
                                emotion: item.emotion || "encouraging",
                              });
                            }
                          }}
                          aria-label="Play Urdu Reply"
                          className="relative z-20 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-3 py-1 font-heading text-xs font-bold text-[#101010] transition hover:bg-[#FF8000]"
                        >
                          <Play className="h-3 w-3 fill-current" strokeWidth={2} />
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
                        style={{ color: "var(--app-text)" }}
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
                    <p
                      className="text-sm sm:text-base"
                      style={{ color: "var(--app-text)" }}
                    >
                      {item.transcript || item.text}
                    </p>
                  )}
                </div>
              );
            })}

            {isLoading && (
              <div
                className="flex items-center gap-2.5 rounded-[25px] border-2 p-3.5"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <Loader2 className="h-4 w-4 animate-spin text-[#FFAE00]" strokeWidth={2} />
                <span className="text-sm" style={{ color: "var(--app-text)" }}>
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
            <div
              className="mb-3 rounded-[25px] border-2 border-[#FFAE00] px-4 py-2.5 text-sm font-semibold"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                color: "var(--app-text)",
              }}
            >
              Viva round complete! You can continue practicing or check your
              Mastery Dashboard.
            </div>
          )}

          {isVoice && (
            <p className="mb-3 text-center font-heading text-xs font-bold uppercase tracking-wider text-[#FFAE00]">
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

            {recorder.isRecording && recorder.interimTranscript && (
              <div
                className="w-full rounded-[20px] border-2 px-4 py-2.5 text-sm"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "#FFAE00",
                  color: "var(--app-text)",
                }}
              >
                <span className="mr-2 text-xs font-semibold text-[#FFAE00]">
                  Hearing:
                </span>
                <span>{recorder.interimTranscript}</span>
              </div>
            )}

            <button
              type="button"
              disabled={isLoading}
              onClick={handleManualMicToggle}
              className={`flex w-full items-center justify-center gap-3 rounded-[25px] px-6 py-4 font-heading font-bold transition disabled:opacity-60 ${
                isLowVision || isVoice ? "min-h-[68px] text-xl" : "text-base"
              }`}
              style={{
                backgroundColor: recorder.isRecording ? "#EF4444" : "#FFAE00",
                color: recorder.isRecording ? "#FFFFFF" : "#101010",
              }}
            >
              {recorder.isRecording ? (
                <>
                  <Square className="h-5 w-5 fill-current" strokeWidth={2} />
                  <span>Send Now &amp; Submit Answer</span>
                </>
              ) : (
                <>
                  <Mic className="h-5 w-5" strokeWidth={2} />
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
                className={`flex-1 rounded-[25px] border-2 px-4 py-3 text-sm outline-none focus:border-[#FFAE00] ${
                  isLowVision ? "text-lg min-h-[54px]" : ""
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
                className={`inline-flex items-center justify-center rounded-[25px] bg-[#FF8000] px-4 py-3 font-heading font-bold text-[#101010] transition disabled:opacity-50 ${
                  isLowVision ? "min-h-[54px]" : ""
                }`}
              >
                <Send className="h-4 w-4" strokeWidth={2} />
              </button>
            </form>

            <div className="flex w-full items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => startNewRound()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[20px] border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[#FFAE00] disabled:opacity-50"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-muted)",
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Restart Round</span>
              </button>

              {!isLiveTalk && (
                <button
                  type="button"
                  onClick={() => void toggleLiveMode()}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[20px] border px-3 py-1.5 text-xs font-semibold text-[#FFAE00] transition-colors hover:border-[#FFAE00] disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  <PhoneCall className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Switch to Live Talk</span>
                </button>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-3 rounded-[25px] border-2 border-red-500 bg-red-500/10 px-4 py-2.5 text-sm text-red-400"
            >
              {error}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
