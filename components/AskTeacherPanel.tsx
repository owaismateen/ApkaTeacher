"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  Gauge,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  Pause,
  PhoneCall,
  PhoneOff,
  Play,
  Send,
  Sparkles,
  Square,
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
  AskTeacherMessage,
  AskTeacherResponse,
  TeacherEmotion,
  TtsPlaybackSpeed,
} from "@/types";

interface AskTeacherPanelProps {
  subject: string;
  topicTitle: string;
  topicContext: string;
  quickPrompts?: string[];
}

const SPEED_OPTIONS: TtsPlaybackSpeed[] = [0.85, 1, 1.15];

export function AskTeacherPanel({
  subject,
  topicTitle,
  topicContext,
  quickPrompts,
}: AskTeacherPanelProps) {
  const {
    mode,
    student,
    isSpeaking,
    ttsSpeed,
    setTtsSpeed,
    speakText,
    prefetchText,
    stopSpeaking,
    announce,
  } = useAccessibility();

  const [messages, setMessages] = useState<AskTeacherMessage[]>([]);
  const [questionInput, setQuestionInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLiveTalk, setIsLiveTalk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scriptView, setScriptView] = useState<"urdu" | "roman" | "english">(
    "urdu"
  );

  const liveTalkRef = useRef<boolean>(false);
  const isLoadingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const liveRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesRef = useRef<AskTeacherMessage[]>([]);
  const reportActivityRef = useRef<() => void>(() => {});
  const startRecordingRef = useRef<(vad: boolean) => Promise<boolean>>(
    async () => false
  );

  messagesRef.current = messages;
  isLoadingRef.current = isLoading;

  const isLowVision = mode === "low-vision";
  const isDyslexia = mode === "dyslexia";
  const isVoice = mode === "voice";

  const clearLiveTimer = useCallback(() => {
    if (liveRestartTimerRef.current) {
      clearTimeout(liveRestartTimerRef.current);
      liveRestartTimerRef.current = null;
    }
  }, []);

  const speakAndContinueLive = useCallback(
    async (text: string, emotion: TeacherEmotion = "encouraging") => {
      clearLiveTimer();
      await speakText(text, "ur", { emotion });
      if (
        mountedRef.current &&
        liveTalkRef.current &&
        !isLoadingRef.current
      ) {
        liveRestartTimerRef.current = setTimeout(() => {
          if (
            mountedRef.current &&
            liveTalkRef.current &&
            !isLoadingRef.current
          ) {
            void startRecordingRef.current(true);
          }
        }, 600);
      }
    },
    [clearLiveTimer, speakText]
  );

  const sendQuestion = useCallback(
    async (opts: {
      questionText?: string;
      audioBase64?: string;
      audioMimeType?: string;
    }) => {
      if (!student || isLoadingRef.current) {
        return;
      }

      reportActivityRef.current();
      clearLiveTimer();
      setError(null);
      setIsLoading(true);
      isLoadingRef.current = true;
      stopSpeaking();

      const currentHistory = messagesRef.current;

      try {
        const res = await fetch("/api/ask-teacher", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: student.id,
            studentName: student.name,
            studyLevel: student.grade,
            examFocus: student.board || "General",
            subject,
            topicTitle,
            topicContext,
            conversationHistory: currentHistory,
            questionText: opts.questionText,
            audioBase64: opts.audioBase64,
            audioMimeType: opts.audioMimeType,
          }),
        });

        const data = (await res.json()) as AskTeacherResponse & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Unable to get teacher response.");
        }

        if (data.reply_urdu) {
          prefetchText(data.reply_urdu, "ur", { emotion: data.emotion });
        }

        const nowIso = new Date().toISOString();
        const studentText =
          data.transcript || opts.questionText || "Spoken Question";

        const nextMessages: AskTeacherMessage[] = [
          ...currentHistory,
          {
            role: "user",
            text: studentText,
            transcript: studentText,
            timestamp: nowIso,
          },
          {
            role: "model",
            text: `${data.reply_urdu}\n(${data.reply_english})`,
            textUrdu: data.reply_urdu,
            textRomanUrdu: data.reply_roman_urdu,
            textEnglish: data.reply_english,
            emotion: data.emotion,
            sourceLabel: data.source_label,
            sourceUrl: data.source_url,
            followUpSuggestions: data.follow_up_suggestions,
            timestamp: nowIso,
          },
        ];

        setMessages(nextMessages);
        announce(data.reply_english);
        setIsLoading(false);
        isLoadingRef.current = false;

        if (isVoice || Boolean(opts.audioBase64) || liveTalkRef.current) {
          void speakAndContinueLive(data.reply_urdu, data.emotion);
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to send question.";
        setError(msg);
        setIsLoading(false);
        isLoadingRef.current = false;
        if (liveTalkRef.current) {
          liveTalkRef.current = false;
          setIsLiveTalk(false);
        }
      }
    },
    [
      announce,
      clearLiveTimer,
      isVoice,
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
      await sendQuestion({ questionText: transcript });
    },
    onAudioReady: async (audioBase64, audioMimeType) => {
      await sendQuestion({ audioBase64, audioMimeType });
    },
    onSpeechActivity: () => {
      reportActivityRef.current();
    },
    onTooShort: (wasVad) => {
      if (wasVad && liveTalkRef.current && mountedRef.current) {
        liveRestartTimerRef.current = setTimeout(() => {
          if (mountedRef.current && liveTalkRef.current && !isLoadingRef.current) {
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

  const focusGuard = useStudyFocusGuard({
    isActive: messages.length > 0 || isLiveTalk || recorder.isRecording,
    isBusy: isLoading,
    isTeacherSpeaking: isSpeaking,
    turnKey: messages.length,
    speakAlert: (alertText, emotion) => speakAndContinueLive(alertText, emotion),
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
    setMessages((prev) => (prev.length === 0 ? prev : []));
    setError((prev) => (prev === null ? prev : null));
    stopLiveMode();
  }, [topicTitle, subject, stopLiveMode]);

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
    audioController.stop();
    stopSpeaking();
    liveTalkRef.current = true;
    setIsLiveTalk(true);
    announce("Live Talk Mode started. Speak your question naturally.");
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
    if (liveTalkRef.current && !isLoading) {
      liveRestartTimerRef.current = setTimeout(() => {
        if (mountedRef.current && liveTalkRef.current && !isLoadingRef.current) {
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
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = questionInput.trim();
    if (!clean || isLoading) {
      return;
    }
    setQuestionInput("");
    void sendQuestion({ questionText: clean });
  };

  const defaultPrompts =
    quickPrompts && quickPrompts.length > 0
      ? quickPrompts
      : [
          "Explain this with a real-life Pakistani example",
          "What is the hardest exam trap here?",
          "Simplify the core idea or formula step by step",
        ];

  const latestSuggestions =
    messages.length > 0
      ? messages[messages.length - 1]?.followUpSuggestions
      : undefined;
  const activeChips =
    latestSuggestions && latestSuggestions.length > 0
      ? latestSuggestions
      : defaultPrompts;

  const liveStatusText = recorder.isRecording
    ? "Listening..."
    : isLoading
      ? "Teacher is thinking..."
      : isSpeaking
        ? "Teacher is speaking..."
        : "Hands-free ready";

  const cardClass = "rounded-[25px] border-2 p-5 sm:p-7";

  return (
    <section
      className={cardClass}
      style={{
        backgroundColor: "var(--app-card)",
        borderColor: "var(--app-border)",
        color: "var(--app-text)",
      }}
    >
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare
              className="h-5 w-5 text-[#FFAE00]"
              strokeWidth={2}
            />
            <h4
              className="font-['Poppins'] text-base font-bold sm:text-lg"
              style={{ color: "var(--app-text)" }}
            >
              Ask Teacher
            </h4>
          </div>
          <p className="mt-0.5 text-sm" style={{ color: "var(--app-muted)" }}>
            Topic: <strong style={{ color: "var(--app-text)" }}>{topicTitle}</strong>
          </p>
        </div>

        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <FocusGuardToggle
            enabled={focusGuard.guardEnabled}
            onToggle={focusGuard.toggleGuard}
          />

          <button
            type="button"
            disabled={isLoading && !isLiveTalk}
            onClick={() => void toggleLiveMode()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[25px] px-4 text-sm font-medium transition disabled:opacity-50"
            style={{
              backgroundColor: isLiveTalk ? "#EF4444" : "#FFAE00",
              color: isLiveTalk ? "#FFFFFF" : "#101010",
            }}
          >
            {isLiveTalk ? (
              <>
                <PhoneOff className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Stop Live</span>
              </>
            ) : (
              <>
                <PhoneCall className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Live Talk</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              recorder.setSpeechLang((prev) =>
                prev === "ur-PK" ? "en-US" : "ur-PK"
              )
            }
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FF8000]"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
              color: "var(--app-text)",
            }}
          >
            <Mic className="h-4 w-4 shrink-0 text-[#FFAE00]" strokeWidth={2} />
            <span>
              {recorder.speechLang === "ur-PK" ? "Mic: Urdu" : "Mic: English"}
            </span>
          </button>

          <div
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[25px] border-2 px-2"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
            }}
          >
            {SPEED_OPTIONS.map((spd) => {
              const active = ttsSpeed === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setTtsSpeed(spd)}
                  aria-pressed={active}
                  className="rounded-[18px] px-2.5 py-1 text-xs font-bold transition"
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

          <button
            type="button"
            onClick={() =>
              setScriptView((prev) =>
                prev === "urdu"
                  ? "roman"
                  : prev === "roman"
                    ? "english"
                    : "urdu"
              )
            }
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FF8000]"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
              color: "var(--app-text)",
            }}
          >
            <Languages className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span>
              {scriptView === "urdu"
                ? "Urdu"
                : scriptView === "roman"
                  ? "Roman Urdu"
                  : "English"}
            </span>
          </button>
        </div>
      </div>

      {isLiveTalk && (
        <div
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[25px] border-2 border-[#FFAE00] px-3.5 py-2.5"
          style={{
            backgroundColor: "var(--app-card-elevated)",
          }}
        >
          <div className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
            <span className="text-xs font-bold sm:text-sm" style={{ color: "var(--app-text)" }}>
              Live Call Active — {liveStatusText}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {recorder.isRecording && (
              <button
                type="button"
                onClick={() => recorder.stopRecording(false)}
                className="inline-flex items-center gap-1 rounded-[25px] bg-[#FFAE00] px-2.5 py-1 text-xs font-bold text-[#101010] hover:bg-[#FF8000]"
              >
                <Send className="h-3 w-3" strokeWidth={2} />
                <span>Send Now</span>
              </button>
            )}
            {isSpeaking && (
              <button
                type="button"
                onClick={handleInterruptTeacher}
                className="relative z-20 inline-flex items-center gap-1 rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00]/15 px-2.5 py-1 text-xs font-bold text-[#FFAE00]"
              >
                <VolumeX className="h-3 w-3" strokeWidth={2} />
                <span>Interrupt / Stop Teacher</span>
              </button>
            )}
          </div>
        </div>
      )}

      <FocusGuardBanner
        alert={focusGuard.activeAlert}
        onDismiss={focusGuard.dismissAlert}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {activeChips.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={isLoading || recorder.isRecording}
            onClick={() => void sendQuestion({ questionText: chip })}
            className={`inline-flex items-center gap-1.5 rounded-[25px] border-2 px-3 py-2 text-left text-xs font-semibold transition hover:border-[#FFAE00] disabled:opacity-50 ${
              isLowVision ? "text-sm min-h-[46px]" : ""
            }`}
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
              color: "var(--app-accent-secondary)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span>{chip}</span>
          </button>
        ))}
      </div>

      {messages.length > 0 && (
        <div className="mb-4 space-y-3">
          {messages.map((msg, idx) => {
            const isModel = msg.role === "model";
            return (
              <div
                key={`${msg.timestamp}-${idx}`}
                className={`rounded-[25px] border-2 p-3.5 sm:p-4 ${
                  isModel ? "" : "ml-auto max-w-[90%]"
                }`}
                style={{
                  backgroundColor: isModel
                    ? "var(--app-card-elevated)"
                    : "var(--app-bg)",
                  borderColor: isModel ? "#FFAE00" : "var(--app-border)",
                }}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{
                      color: isModel ? "#FFAE00" : "#FF8000",
                    }}
                  >
                    {isModel ? "Aapka Teacher" : student?.name || "You"}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {isModel && msg.sourceLabel && (
                      msg.sourceUrl ? (
                        <a
                          href={msg.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-[25px] border-2 border-[#363636] px-2.5 py-0.5 text-[11px] font-semibold text-[#FF8000] underline-offset-2 hover:underline"
                        >
                          <span>{msg.sourceLabel}</span>
                          <ExternalLink className="h-3 w-3" strokeWidth={2} />
                        </a>
                      ) : (
                        <span
                          className="rounded-[25px] border-2 border-[#363636] px-2.5 py-0.5 text-[11px] font-semibold text-[#A1A1AA]"
                        >
                          {msg.sourceLabel}
                        </span>
                      )
                    )}

                    {isModel && msg.textUrdu && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isSpeaking) {
                            audioController.stop();
                            stopSpeaking();
                          } else {
                            void speakText(msg.textUrdu || "", "ur", {
                              emotion: msg.emotion || "encouraging",
                            });
                          }
                        }}
                        className="relative z-20 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-2.5 py-1 text-xs font-bold text-[#101010] hover:bg-[#FF8000]"
                      >
                        {isSpeaking ? (
                          <>
                            <Pause className="h-3 w-3 fill-current" strokeWidth={2} />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3 fill-current" strokeWidth={2} />
                            <span>Listen</span>
                          </>
                        )}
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
                    {scriptView === "urdu" && (
                      <p
                        dir="rtl"
                        className={`urdu-text text-right text-white ${
                          isDyslexia
                            ? "text-lg leading-loose tracking-wide"
                            : "text-base sm:text-lg"
                        }`}
                      >
                        {msg.textUrdu}
                      </p>
                    )}
                    {scriptView === "roman" && (
                      <p className="text-sm text-white sm:text-base">
                        {msg.textRomanUrdu}
                      </p>
                    )}
                    {(scriptView === "english" ||
                      scriptView === "urdu" ||
                      isDyslexia) &&
                      msg.textEnglish && (
                        <p
                          className={
                            scriptView === "english"
                              ? "text-sm text-white sm:text-base"
                              : "border-t border-[#363636] pt-2 text-xs text-[#A1A1AA] sm:text-sm"
                          }
                        >
                          {msg.textEnglish}
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="text-sm text-white sm:text-base">
                    {msg.transcript || msg.text}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {isLoading && (
        <div
          className="mb-4 flex items-center gap-2.5 rounded-[25px] border-2 border-[#363636] p-3.5 text-white"
          style={{
            backgroundColor: "#1A1A1A",
          }}
        >
          <Loader2
            className="h-4 w-4 animate-spin text-[#FFAE00]"
            strokeWidth={2}
          />
          <span className="text-sm">
            Aapka Teacher is preparing a clear explanation...
          </span>
        </div>
      )}

      <div className="space-y-3">
        <MicAudioVisualizer
          stream={recorder.activeStream}
          isRecording={recorder.isRecording}
          recordingSeconds={recorder.recordingSeconds}
          mode={mode}
        />

        {recorder.isRecording && recorder.interimTranscript && (
          <div
            className="rounded-[20px] border-2 px-4 py-2.5 text-sm"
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

        <form onSubmit={handleFormSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="flex flex-1 gap-2">
            <input
              type="text"
              value={questionInput}
              onChange={(e) => {
                setQuestionInput(e.target.value);
                focusGuard.reportActivity();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleFormSubmit(e);
                }
              }}
              disabled={isLoading || recorder.isRecording}
              placeholder="Ask any doubt about this topic in Urdu or English..."
              className={`flex-1 rounded-[25px] border-2 px-4 py-3 text-sm outline-none transition focus:border-[#FFAE00] ${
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
              disabled={isLoading || recorder.isRecording || !questionInput.trim()}
              aria-label="Send Question"
              className={`inline-flex items-center justify-center rounded-[25px] bg-[#FFAE00] px-4 py-2.5 font-bold text-[#101010] transition hover:bg-[#FF8000] disabled:opacity-50 ${
                isLowVision ? "min-h-[54px]" : ""
              }`}
            >
              <Send className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={handleManualMicToggle}
            className={`inline-flex items-center justify-center gap-2 rounded-[25px] px-4 py-2.5 text-xs font-bold transition disabled:opacity-50 sm:text-sm ${
              isLowVision || isVoice ? "min-h-[54px] text-base" : ""
            }`}
            style={{
              backgroundColor: recorder.isRecording ? "#EF4444" : "#FF8000",
              color: recorder.isRecording ? "#FFFFFF" : "#101010",
            }}
          >
            {recorder.isRecording ? (
              <>
                <Square className="h-4 w-4 fill-current" strokeWidth={2} />
                <span>Send Now</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" strokeWidth={2} />
                <span>Ask by Voice</span>
              </>
            )}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="rounded-[25px] border-2 border-red-500 bg-red-500/10 px-4 py-2.5 text-sm text-red-400"
          >
            {error}
          </div>
        )}
      </div>
    </section>
  );
}
