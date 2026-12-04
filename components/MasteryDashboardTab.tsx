"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Download,
  FileText,
  Loader2,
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
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/mastery?studentId=${encodeURIComponent(student.id)}`
      );
      const json = (await res.json()) as MasteryDashboardResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load mastery data.");
      }
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load mastery dashboard."
      );
    } finally {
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

  const cardClass = `rounded-2xl p-4 sm:p-5 ${
    isLowVision ? "border-4 border-[#FACC15]" : "border"
  }`;

  if (isLoading && !data) {
    return (
      <div
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="flex items-center justify-center gap-2 py-10">
          <Loader2
            className="h-5 w-5 animate-spin"
            style={{ color: "var(--app-accent)" }}
          />
          <span className="text-sm font-medium">
            Loading live mastery tracker from Supabase...
          </span>
        </div>
      </div>
    );
  }

  if (showCheatSheet && data) {
    return (
      <div className="space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCheatSheet(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-semibold"
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
              color: "var(--app-text)",
            }}
          >
            <X className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => exportMasteryCheatSheetPdf(data, student)}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold"
            style={{
              backgroundColor: "var(--app-accent)",
              color: "#09090B",
            }}
          >
            <Download className="h-4 w-4" />
            <span>Download A4 PDF Cheat Sheet</span>
          </button>
        </div>

        <article
          className="print-card rounded-2xl border p-5 sm:p-7"
          style={{
            backgroundColor: "var(--app-card)",
            borderColor: "var(--app-border)",
          }}
        >
          <div className="border-b pb-4" style={{ borderColor: "var(--app-border)" }}>
            <h2 className="text-xl font-bold sm:text-2xl">
              Aapka Teacher — Exam Revision Cheat Sheet
            </h2>
            <p className="mt-1 text-sm" style={{ color: "var(--app-muted)" }}>
              Learner: {student?.name} • {formatStudyLevelLabel(student?.grade)} •{" "}
              {student?.board} • Overall Readiness: {data.overallReadiness}%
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
                    className="print-card rounded-xl border p-4"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold">
                        [{item.subject}] {item.topic_name}
                      </h3>
                      <span className="text-xs font-bold">
                        Mastery: {item.mastery_score}%
                      </span>
                    </div>
                    {item.revision_notes && (
                      <p className="mt-1.5 text-sm">{item.revision_notes}</p>
                    )}
                    {item.weak_concepts.length > 0 && (
                      <p className="mt-1.5 text-xs font-semibold text-amber-400">
                        Revise Carefully: {item.weak_concepts.join(" • ")}
                      </p>
                    )}
                  </div>
                ))}

                {data.sessions.slice(0, 5).map((session) => (
                  <div
                    key={session.id}
                    className="print-card rounded-xl border p-4"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <h4 className="font-bold">
                      {session.subject}: {session.topic_title}
                    </h4>
                    <p dir="rtl" className="urdu-text mt-2 text-right text-sm">
                      {session.explanation_urdu}
                    </p>
                    <p className="mt-2 text-xs sm:text-sm">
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

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/60 bg-red-500/10 px-4 py-3 text-sm text-red-400"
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
              <Award
                className="h-5 w-5"
                style={{ color: "var(--app-accent)" }}
              />
              <span
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: "var(--app-accent)" }}
              >
                {formatStudyLevelLabel(student?.grade)} • {student?.board}
              </span>
            </div>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">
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
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold sm:text-sm"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              <RefreshCw className="h-4 w-4" />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCheatSheet(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold sm:text-sm"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              <Printer className="h-4 w-4" />
              <span>Preview Sheet</span>
            </button>

            <button
              type="button"
              onClick={handlePrintCheatSheet}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold sm:text-sm ${
                isLowVision || isVoice ? "min-h-[54px] text-base" : ""
              }`}
              style={{
                backgroundColor: "var(--app-accent)",
                color: "#09090B",
              }}
            >
              <Download className="h-4 w-4" />
              <span>Download A4 Cheat Sheet PDF</span>
            </button>
          </div>
        </div>

        <div
          className="mt-4 h-3.5 w-full overflow-hidden rounded-full border"
          style={{
            backgroundColor: "var(--app-card-elevated)",
            borderColor: "var(--app-border)",
          }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${readiness}%`,
              backgroundColor:
                readiness >= 70
                  ? "var(--app-accent-secondary)"
                  : "var(--app-accent)",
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
            className="mt-4 w-full rounded-xl border-2 border-amber-500 py-3 text-base font-bold text-amber-400"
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
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold sm:text-lg">
          <AlertTriangle className="h-5 w-5 text-amber-400" />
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
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase text-amber-400">
                      {entry.subject} • {entry.score}% Mastery
                    </span>
                    <h4 className="font-bold">{entry.topicName}</h4>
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-zinc-950"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>Practice Viva</span>
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {entry.weakConcepts.map((wc) => (
                    <span
                      key={wc}
                      className="rounded-md border border-amber-500/50 bg-zinc-950/60 px-2.5 py-0.5 text-xs font-semibold text-amber-200"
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
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold sm:text-lg">
          <TrendingUp
            className="h-5 w-5"
            style={{ color: "var(--app-accent-secondary)" }}
          />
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
                <h4
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: "var(--app-accent)" }}
                >
                  {subj}
                </h4>

                {records.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border p-3.5"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{rec.topic_name}</span>
                      <span
                        className="text-sm font-bold"
                        style={{
                          color:
                            rec.mastery_score >= 70
                              ? "var(--app-accent-secondary)"
                              : "var(--app-accent)",
                        }}
                      >
                        {rec.mastery_score}%
                      </span>
                    </div>

                    <div
                      className="mt-2 h-2 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: "var(--app-card)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${rec.mastery_score}%`,
                          backgroundColor:
                            rec.mastery_score >= 70
                              ? "var(--app-accent-secondary)"
                              : "var(--app-accent)",
                        }}
                      />
                    </div>

                    {rec.revision_notes && (
                      <p
                        className="mt-2 text-xs"
                        style={{ color: "var(--app-muted)" }}
                      >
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
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold sm:text-lg">
          <FileText
            className="h-5 w-5"
            style={{ color: "var(--app-accent)" }}
          />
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
                  className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  <div>
                    <span
                      className="text-xs font-bold uppercase"
                      style={{ color: "var(--app-accent-secondary)" }}
                    >
                      {session.subject}
                    </span>
                    <p className="font-bold">{session.topic_title}</p>
                    <p
                      className="text-xs"
                      style={{ color: "var(--app-muted)" }}
                    >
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
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
                      style={{
                        backgroundColor: "var(--app-card)",
                        borderColor: "var(--app-border)",
                        color: "var(--app-text)",
                      }}
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Review Lesson</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onStartVivaFromTopic(lesson)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
                      style={{
                        backgroundColor: "var(--app-accent)",
                        color: "#09090B",
                      }}
                    >
                      <Mic className="h-3.5 w-3.5" />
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
