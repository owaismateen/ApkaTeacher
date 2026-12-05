"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Download,
  FileText,
  Mic,
  Printer,
  RefreshCw,
  TrendingUp,
  X,
} from "lucide-react";
import { formatStudyLevelLabel } from "@/components/AccessibilityBar";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { exportMasteryCheatSheetPdf } from "@/lib/pdfReport";
import type {
  MasteryDashboardResponse,
  MasteryRecord,
  ScanLessonResult,
  StudySession,
} from "@/types";

interface MasteryDashboardTabProps {
  refreshKey: number;
  onOpenSession: (lesson: ScanLessonResult) => void;
  onStartVivaFromTopic: (lesson: ScanLessonResult) => void;
  onStartFirstLesson?: () => void;
}

function sessionToScanResult(session: StudySession): ScanLessonResult {
  const chunks = session.explanation_urdu
    .split(/(?<=[۔.!؟\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    sessionId: session.id,
    subject: session.subject,
    topicTitle: session.topic_title,
    explanationUrdu: session.explanation_urdu,
    explanationUrduChunks: chunks.length > 0 ? chunks : [session.explanation_urdu],
    explanationRomanUrdu: session.explanation_english,
    explanationEnglish: session.explanation_english,
    keyTerms: [],
    diagramBreakdown: [],
    boardQuestions: Array.isArray(session.board_questions)
      ? session.board_questions
      : [],
    citations: [],
    createdAt: session.created_at,
  };
}

export function MasteryDashboardTab({
  refreshKey,
  onOpenSession,
  onStartVivaFromTopic,
  onStartFirstLesson,
}: MasteryDashboardTabProps) {
  const { mode, student, announce, speakText } = useAccessibility();
  const [data, setData] = useState<MasteryDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCheatSheet, setShowCheatSheet] = useState(false);

  const isLowVision = mode === "low-vision";
  const isVoice = mode === "voice";

  const fetchDashboard = useCallback(async () => {
    if (!student?.id) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(
        `/api/mastery?studentId=${encodeURIComponent(student.id)}`,
        { signal: controller.signal }
      );
      const json = (await res.json()) as MasteryDashboardResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load mastery data.");
      }
      setData(json);
    } catch (err) {
      const message =
        err instanceof Error && err.name === "AbortError"
          ? "Request timed out while loading mastery data."
          : err instanceof Error
            ? err.message
            : "Unable to load mastery dashboard.";
      setError(message);
      setData((prev) =>
        prev ?? {
          student: null,
          overallReadiness: 0,
          mastery: [],
          sessions: [],
        }
      );
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoading(false);
    }
  }, [student?.id]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard, refreshKey]);

  const groupedBySubject = useMemo(() => {
    const map = new Map<string, MasteryRecord[]>();
    for (const row of data?.mastery ?? []) {
      const list = map.get(row.subject) ?? [];
      list.push(row);
      map.set(row.subject, list);
    }
    return Array.from(map.entries());
  }, [data?.mastery]);

  const weakConceptEntries = useMemo(() => {
    const items: Array<{
      subject: string;
      topicName: string;
      score: number;
      weakConcepts: string[];
      revisionNotes: string;
    }> = [];

    for (const row of data?.mastery ?? []) {
      if (row.weak_concepts && row.weak_concepts.length > 0) {
        items.push({
          subject: row.subject,
          topicName: row.topic_name,
          score: row.mastery_score,
          weakConcepts: row.weak_concepts,
          revisionNotes: row.revision_notes,
        });
      }
    }
    return items;
  }, [data?.mastery]);

  const handlePrintCheatSheet = () => {
    if (!data) {
      return;
    }
    announce("Generating light-paper A4 revision cheat sheet PDF.");
    exportMasteryCheatSheetPdf(data, student);
  };

  const startQuickTopicViva = (subject: string, topicTitle: string, notes: string) => {
    const matchingSession = data?.sessions.find(
      (s) =>
        s.subject.toLowerCase() === subject.toLowerCase() &&
        s.topic_title.toLowerCase() === topicTitle.toLowerCase()
    );
    if (matchingSession) {
      onStartVivaFromTopic(sessionToScanResult(matchingSession));
      return;
    }

    onStartVivaFromTopic({
      sessionId: "",
      subject,
      topicTitle,
      explanationUrdu: notes || topicTitle,
      explanationUrduChunks: [notes || topicTitle],
      explanationRomanUrdu: notes || topicTitle,
      explanationEnglish: notes || `Board exam topic: ${topicTitle}`,
      keyTerms: [],
      diagramBreakdown: [],
      boardQuestions: [],
      citations: [],
      createdAt: new Date().toISOString(),
    });
  };

  const cardClass = "rounded-[25px] border-2 p-4 sm:p-5";

  if (isLoading && !data) {
    return (
      <div className="space-y-5">
        <div
          className={cardClass}
          style={{
            backgroundColor: "var(--app-card)",
            borderColor: "var(--app-border)",
          }}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2.5">
              <div className="h-4 w-36 animate-pulse rounded-full bg-[#1A1A1A]" />
              <div className="h-8 w-56 animate-pulse rounded-[12px] bg-[#1A1A1A]" />
              <div className="h-4 w-44 animate-pulse rounded-[10px] bg-[#1A1A1A]" />
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="h-10 w-24 animate-pulse rounded-[25px] bg-[#1A1A1A]" />
              <div className="h-10 w-32 animate-pulse rounded-[25px] bg-[#1A1A1A]" />
              <div className="h-10 w-44 animate-pulse rounded-[25px] bg-[#1A1A1A]" />
            </div>
          </div>
          <div className="mt-5 h-3.5 w-full animate-pulse rounded-[25px] bg-[#1A1A1A]" />
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div
            className={cardClass}
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <div className="h-5 w-40 animate-pulse rounded-[10px] bg-[#1A1A1A]" />
            <div className="mt-4 space-y-3">
              <div className="h-16 w-full animate-pulse rounded-[20px] bg-[#1A1A1A]" />
              <div className="h-16 w-full animate-pulse rounded-[20px] bg-[#1A1A1A]" />
            </div>
          </div>
          <div
            className={cardClass}
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <div className="h-5 w-44 animate-pulse rounded-[10px] bg-[#1A1A1A]" />
            <div className="mt-4 space-y-3">
              <div className="h-16 w-full animate-pulse rounded-[20px] bg-[#1A1A1A]" />
              <div className="h-16 w-full animate-pulse rounded-[20px] bg-[#1A1A1A]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (showCheatSheet && data) {
    return (
      <div className="space-y-4" style={{ color: "var(--app-text)" }}>
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCheatSheet(false)}
            className="inline-flex h-10 items-center gap-1.5 rounded-[25px] border-2 px-4 font-heading text-sm font-semibold transition hover:border-[#FFAE00]"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
              color: "var(--app-text)",
            }}
          >
            <X className="h-4 w-4" strokeWidth={2} />
            <span>Back to Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => exportMasteryCheatSheetPdf(data, student)}
            className="inline-flex h-10 items-center gap-2 rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-5 font-heading text-sm font-bold text-[#101010] transition hover:bg-[#FF8000]"
          >
            <Download className="h-4 w-4" strokeWidth={2} />
            <span>Download A4 PDF Cheat Sheet</span>
          </button>
        </div>

        <article
          className="print-card rounded-[25px] border-2 p-5 sm:p-7"
          style={{
            backgroundColor: "var(--app-card)",
            borderColor: "var(--app-border)",
          }}
        >
          <div className="border-b-2 pb-4" style={{ borderColor: "var(--app-border)" }}>
            <h2 className="font-heading text-xl font-bold sm:text-2xl" style={{ color: "var(--app-text)" }}>
              Aapka Teacher — Exam Revision Cheat Sheet
            </h2>
            <p className="mt-1 text-sm" style={{ color: "var(--app-muted)" }}>
              Learner: {student?.name}
              {student?.grade && student.grade !== "General"
                ? ` • ${formatStudyLevelLabel(student.grade)}`
                : ""}
              {student?.board && student.board !== "General"
                ? ` • ${student.board}`
                : ""}{" "}
              • Overall Readiness: {data.overallReadiness}%
            </p>
          </div>

          <div className="mt-5 space-y-5">
            {data.mastery.length === 0 && data.sessions.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--app-muted)" }}>
                Scan a page, upload PDF slides, or complete an Urdu viva round
                to populate your study cheat sheet.
              </p>
            ) : (
              <>
                {data.mastery.map((item) => (
                  <div
                    key={item.id}
                    className="print-card rounded-[25px] border-2 p-4"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-heading font-bold" style={{ color: "var(--app-text)" }}>
                        [{item.subject}] {item.topic_name}
                      </h3>
                      <span className="rounded-[25px] bg-[#FFAE00] px-2.5 py-0.5 text-xs font-bold text-[#101010]">
                        Mastery: {item.mastery_score}%
                      </span>
                    </div>
                    {item.revision_notes && (
                      <p className="mt-1.5 text-sm" style={{ color: "var(--app-text)" }}>{item.revision_notes}</p>
                    )}
                    {item.weak_concepts.length > 0 && (
                      <p className="mt-1.5 text-xs font-semibold text-[#FF8000]">
                        Revise Carefully: {item.weak_concepts.join(" • ")}
                      </p>
                    )}
                  </div>
                ))}

                {data.sessions.slice(0, 5).map((session) => (
                  <div
                    key={session.id}
                    className="print-card rounded-[25px] border-2 p-4"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <h4 className="font-heading font-bold" style={{ color: "var(--app-text)" }}>
                      {session.subject}: {session.topic_title}
                    </h4>
                    <p dir="rtl" className="urdu-text mt-2 text-right text-sm" style={{ color: "var(--app-text)" }}>
                      {session.explanation_urdu}
                    </p>
                    <p className="mt-2 text-xs sm:text-sm" style={{ color: "var(--app-muted)" }}>
                      {session.explanation_english}
                    </p>
                  </div>
                ))}
              </>
            )}
          </div>
        </article>
      </div>
    );
  }

  const readiness = data?.overallReadiness ?? 0;
  const isEmpty =
    !isLoading &&
    (data?.sessions.length ?? 0) === 0 &&
    (data?.mastery.length ?? 0) === 0;

  if (isEmpty) {
    return (
      <div className="space-y-4" style={{ color: "var(--app-text)" }}>
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[25px] border-2 px-4 py-3 text-sm text-[#FFAE00]"
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              className="whitespace-nowrap rounded-[20px] border px-3 py-1 text-xs font-semibold hover:border-[#FFAE00]"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              Retry
            </button>
          </div>
        )}

        <section
          className="rounded-[25px] border-2 px-6 py-12 text-center sm:px-10 sm:py-16"
          style={{
            backgroundColor: "var(--app-card)",
            borderColor: "var(--app-border)",
          }}
        >
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] border-2 text-[#FFAE00]"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
            }}
          >
            <BookOpen className="h-6 w-6" strokeWidth={2} />
          </div>
          <h2
            className="mt-4 font-['Poppins'] text-xl font-bold sm:text-2xl"
            style={{ color: "var(--app-text)" }}
          >
            No Study Sessions Yet
          </h2>
          <p
            className="mx-auto mt-2 max-w-md text-sm leading-relaxed"
            style={{ color: "var(--app-muted)" }}
          >
            Scan your notes, upload lecture slides, or type any topic in Scan &amp; Learn to unlock your mastery scores and revision cheat sheets.
          </p>
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => onStartFirstLesson?.()}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-6 py-3 font-['Poppins'] text-sm font-bold text-[#101010] transition-colors hover:bg-[#FF8000] sm:text-base"
            >
              <span>Start Your First Lesson</span>
              <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5" style={{ color: "var(--app-text)" }}>
      {error && (
        <div
          role="alert"
          className="rounded-[25px] border-2 border-red-500 bg-red-500/10 px-4 py-3 text-sm text-red-400"
        >
          {error}
        </div>
      )}

      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[#FFAE00]" strokeWidth={2} />
              <span className="font-heading text-xs font-bold uppercase tracking-wider text-[#FFAE00]">
                {student?.grade && student.grade !== "General"
                  ? `${formatStudyLevelLabel(student.grade)} • `
                  : ""}
                {student?.board && student.board !== "General"
                  ? `${student.board}`
                  : "Exam Readiness"}
              </span>
            </div>
            <h2 className="mt-1 font-heading text-2xl font-bold sm:text-3xl" style={{ color: "var(--app-text)" }}>
              {readiness}% Exam Readiness
            </h2>
            <p className="mt-1 text-sm" style={{ color: "var(--app-muted)" }}>
              {data?.mastery.length ?? 0} topics tracked •{" "}
              {data?.sessions.length ?? 0} study scans saved
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              className={`inline-flex h-10 items-center gap-1.5 rounded-[25px] border-2 px-4 font-heading text-xs font-semibold transition hover:border-[#FFAE00] sm:text-sm ${
                mode === "dyslexia"
                  ? "border-[#C9BFA6] bg-[#F2EAD7] text-[#1A1A1A] hover:bg-[#E6DBBE]"
                  : "border-[#363636] bg-[#1A1A1A] text-white"
              }`}
            >
              <RefreshCw className="h-4 w-4" strokeWidth={2} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCheatSheet(true)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-[25px] border-2 px-4 font-heading text-xs font-semibold transition hover:border-[#FFAE00] sm:text-sm ${
                mode === "dyslexia"
                  ? "border-[#C9BFA6] bg-[#F2EAD7] text-[#1A1A1A] hover:bg-[#E6DBBE]"
                  : "border-[#363636] bg-[#1A1A1A] text-white"
              }`}
            >
              <Printer className="h-4 w-4" strokeWidth={2} />
              <span>Preview Sheet</span>
            </button>

            <button
              type="button"
              onClick={handlePrintCheatSheet}
              className={`inline-flex h-10 items-center gap-2 rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-4 font-heading text-xs font-bold text-[#101010] transition hover:bg-[#FF8000] sm:text-sm ${
                isLowVision || isVoice ? "min-h-[54px] text-base" : ""
              }`}
            >
              <Download className="h-4 w-4" strokeWidth={2} />
              <span>Download A4 Cheat Sheet PDF</span>
            </button>
          </div>
        </div>

        <div
          className="mt-4 h-3.5 w-full overflow-hidden rounded-[25px] border-2"
          style={{
            backgroundColor: "var(--app-card-elevated)",
            borderColor: "var(--app-border)",
          }}
        >
          <div
            className="h-full rounded-[25px] transition-all duration-500"
            style={{
              width: `${readiness}%`,
              backgroundColor: readiness >= 70 ? "#FF8000" : "#FFAE00",
            }}
          />
        </div>

        {isVoice && (
          <button
            type="button"
            onClick={() =>
              void speakText(
                `آپ کی مجموعی امتحان کی تیاری ${readiness} فیصد ہے، اور ${data?.mastery.length ?? 0} موضوعات ریکارڈ ہو چکے ہیں۔`,
                "ur"
              )
            }
            className="mt-4 w-full rounded-[25px] border-2 border-[#FFAE00] bg-[#1A1A1A] py-3 font-heading text-base font-bold text-[#FFAE00]"
          >
            Read Readiness Summary in Urdu
          </button>
        )}
      </section>

      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-bold sm:text-lg" style={{ color: "var(--app-text)" }}>
          <AlertTriangle className="h-5 w-5 text-[#FFAE00]" strokeWidth={2} />
          <span>Weak Concepts to Revise</span>
        </h3>

        {weakConceptEntries.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--app-muted)" }}>
            No weak concepts flagged yet. Complete a Spoken Urdu Viva round so
            Aapka Teacher can identify and log areas to revise.
          </p>
        ) : (
          <div className="space-y-3">
            {weakConceptEntries.map((entry, idx) => (
              <div
                key={`${entry.subject}-${entry.topicName}-${idx}`}
                className="rounded-[25px] border-2 p-4"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-heading text-xs font-bold uppercase text-[#FF8000]">
                      {entry.subject} • {entry.score}% Mastery
                    </span>
                    <h4 className="font-heading font-bold" style={{ color: "var(--app-text)" }}>
                      {entry.topicName}
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      startQuickTopicViva(
                        entry.subject,
                        entry.topicName,
                        entry.revisionNotes
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-3 py-2 font-heading text-xs font-bold text-[#101010] transition hover:bg-[#FF8000]"
                  >
                    <Mic className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Practice Viva</span>
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {entry.weakConcepts.map((wc) => (
                    <span
                      key={wc}
                      className={`rounded-[25px] border-2 px-2.5 py-0.5 text-xs font-semibold ${
                        mode === "dyslexia"
                          ? "border-[#C9BFA6] bg-[#F2EAD7] text-[#1A1A1A]"
                          : "border-[#363636] bg-[#101010] text-white"
                      }`}
                    >
                      {wc}
                    </span>
                  ))}
                </div>

                {entry.revisionNotes && (
                  <p className="mt-2 text-xs sm:text-sm" style={{ color: "var(--app-muted)" }}>
                    {entry.revisionNotes}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-bold sm:text-lg" style={{ color: "var(--app-text)" }}>
          <TrendingUp className="h-5 w-5 text-[#FF8000]" strokeWidth={2} />
          <span>Subject-Wise Topic Mastery</span>
        </h3>

        {groupedBySubject.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--app-muted)" }}>
            Scan your first textbook page to start tracking subject mastery.
          </p>
        ) : (
          <div className="space-y-4">
            {groupedBySubject.map(([subj, records]) => (
              <div key={subj} className="space-y-2.5">
                <h4 className="font-heading text-xs font-bold uppercase tracking-wider text-[#FFAE00]">
                  {subj}
                </h4>

                {records.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-[25px] border-2 p-3.5"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold" style={{ color: "var(--app-text)" }}>{rec.topic_name}</span>
                      <span
                        className="font-heading text-sm font-bold"
                        style={{
                          color: rec.mastery_score >= 70 ? "#FF8000" : "#FFAE00",
                        }}
                      >
                        {rec.mastery_score}%
                      </span>
                    </div>

                    <div
                      className="mt-2 h-2 w-full overflow-hidden rounded-[25px] border"
                      style={{
                        backgroundColor: "var(--app-card)",
                        borderColor: "var(--app-border)",
                      }}
                    >
                      <div
                        className="h-full rounded-[25px]"
                        style={{
                          width: `${rec.mastery_score}%`,
                          backgroundColor:
                            rec.mastery_score >= 70 ? "#FF8000" : "#FFAE00",
                        }}
                      />
                    </div>

                    {rec.revision_notes && (
                      <p className="mt-2 text-xs" style={{ color: "var(--app-muted)" }}>
                        {rec.revision_notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-bold sm:text-lg" style={{ color: "var(--app-text)" }}>
          <FileText className="h-5 w-5 text-[#FFAE00]" strokeWidth={2} />
          <span>Recent Scanned Sessions</span>
        </h3>

        {!data?.sessions.length ? (
          <p className="text-sm" style={{ color: "var(--app-muted)" }}>
            No scanned textbook sessions yet.
          </p>
        ) : (
          <div className="space-y-3">
            {data.sessions.map((session) => {
              const lesson = sessionToScanResult(session);
              return (
                <div
                  key={session.id}
                  className="flex flex-col justify-between gap-3 rounded-[25px] border-2 p-3.5 sm:flex-row sm:items-center"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  <div>
                    <span className="font-heading text-xs font-bold uppercase text-[#FF8000]">
                      {session.subject}
                    </span>
                    <p className="font-bold" style={{ color: "var(--app-text)" }}>{session.topic_title}</p>
                    <p className="text-xs" style={{ color: "var(--app-muted)" }}>
                      {new Date(session.created_at).toLocaleDateString()} •{" "}
                      {Array.isArray(session.board_questions)
                        ? session.board_questions.length
                        : 0}{" "}
                      board questions
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenSession(lesson)}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-[25px] border-2 px-3.5 font-heading text-xs font-semibold transition hover:border-[#FFAE00] ${
                        mode === "dyslexia"
                          ? "border-[#C9BFA6] bg-[#F2EAD7] text-[#1A1A1A] hover:bg-[#E6DBBE]"
                          : "border-[#363636] bg-[#101010] text-white"
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5" strokeWidth={2} />
                      <span>Review Lesson</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onStartVivaFromTopic(lesson)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-[25px] border-2 border-[#FFAE00] bg-[#FFAE00] px-3.5 font-heading text-xs font-bold text-[#101010] transition hover:bg-[#FF8000]"
                    >
                      <Mic className="h-3.5 w-3.5" strokeWidth={2} />
                      <span>Urdu Viva</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
