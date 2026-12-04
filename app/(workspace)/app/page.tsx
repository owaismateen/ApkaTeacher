"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BarChart3, Camera, Loader2, Mic } from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { audioController } from "@/lib/audioController";
import { MasteryDashboardTab } from "@/components/MasteryDashboardTab";
import { OnboardingCard } from "@/components/OnboardingCard";
import { ScanLearnTab, type ScanTabMode } from "@/components/ScanLearnTab";
import { VivaTab } from "@/components/VivaTab";
import type { CheckWorkResult, ScanLessonResult } from "@/types";

type WorkspaceTab = "scan" | "viva" | "mastery";

const TABS: Array<{
  id: WorkspaceTab;
  label: string;
  mobileLabel: string;
  urduLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    id: "scan",
    label: "1. Scan & Learn",
    mobileLabel: "1. Scan",
    urduLabel: "اسکین اور سبق",
    icon: Camera,
  },
  {
    id: "viva",
    label: "2. Spoken Urdu Viva",
    mobileLabel: "2. Viva",
    urduLabel: "اردو وائیوا",
    icon: Mic,
  },
  {
    id: "mastery",
    label: "3. Mastery & Revision",
    mobileLabel: "3. Mastery",
    urduLabel: "کارکردگی اور دہرائی",
    icon: BarChart3,
  },
];

export default function WorkspacePage() {
  const { mode, student, isHydrated, announce, speakText } =
    useAccessibility();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("scan");
  const [scanMode, setScanMode] = useState<ScanTabMode>("explain");
  const [activeLesson, setActiveLesson] = useState<ScanLessonResult | null>(
    null
  );
  const [activeCheckResult, setActiveCheckResult] =
    useState<CheckWorkResult | null>(null);
  const [vivaAutoStartSignal, setVivaAutoStartSignal] = useState(0);
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);

  const isLowVision = mode === "low-vision";
  const isVoice = mode === "voice";
  const hasUnlockedSteps = Boolean(activeLesson || activeCheckResult);

  const derivedVivaLesson = useMemo<ScanLessonResult | null>(() => {
    if (activeLesson) return activeLesson;
    if (!activeCheckResult) return null;
    const mistakeSummary = activeCheckResult.mistakes_found
      .map(
        (m) =>
          `${m.step_or_line}: wrote "${m.student_wrote}" — Issue: ${m.why_it_is_wrong_english} (Fix: ${m.corrected_step})`
      )
      .join("\n");
    return {
      sessionId: activeCheckResult.sessionId || "",
      subject: activeCheckResult.subject,
      topicTitle: activeCheckResult.topic_title,
      explanationUrdu: activeCheckResult.summary_urdu,
      explanationUrduChunks: [activeCheckResult.summary_urdu],
      explanationRomanUrdu: activeCheckResult.summary_roman_urdu,
      explanationEnglish: `Diagnosed Check My Work session (Accuracy: ${activeCheckResult.accuracy_score}%). Weak concepts: ${activeCheckResult.weak_concepts.join(", ") || "None"}. ${mistakeSummary || activeCheckResult.summary_english}`,
      keyTerms: activeCheckResult.weak_concepts,
      diagramBreakdown: [],
      boardQuestions: [],
      citations: [],
      createdAt: new Date().toISOString(),
    };
  }, [activeLesson, activeCheckResult]);

  const switchTab = (nextTab: WorkspaceTab) => {
    if (nextTab !== "scan" && !hasUnlockedSteps) {
      return;
    }
    audioController.stop();
    setActiveTab(nextTab);
    const meta = TABS.find((t) => t.id === nextTab);
    if (meta) {
      announce(`Switched to ${meta.label}`);
      if (isVoice) {
        void speakText(`${meta.urduLabel} کھل گیا ہے۔`, "ur");
      }
    }
  };

  useEffect(() => {
    return () => {
      audioController.stop();
    };
  }, []);

  const handleLessonReady = (lesson: ScanLessonResult) => {
    setActiveLesson(lesson);
    setDashboardRefreshKey((k) => k + 1);
  };

  const handleCheckWorkReady = (result: CheckWorkResult) => {
    setActiveCheckResult(result);
    if (result.dbUpdated) {
      setDashboardRefreshKey((k) => k + 1);
    }
  };

  const handleStartViva = (lesson: ScanLessonResult) => {
    setActiveLesson(lesson);
    setVivaAutoStartSignal((s) => s + 1);
    setActiveTab("viva");
    announce(`Starting Spoken Urdu Viva on ${lesson.topicTitle}`);
  };

  const handleOpenSession = (lesson: ScanLessonResult) => {
    setActiveLesson(lesson);
    setScanMode("explain");
    audioController.stop();
    setActiveTab("scan");
  };

  if (!isHydrated) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2
          className="h-7 w-7 animate-spin text-[#FFAE00]"
          strokeWidth={2}
        />
      </div>
    );
  }

  if (!student) {
    return <OnboardingCard />;
  }

  return (
    <div className="space-y-6">
      {hasUnlockedSteps && (
        <nav
          aria-label="Primary Workspace Navigation"
          className="no-print no-scrollbar flex items-center gap-2 overflow-x-auto rounded-[25px] border-2 p-1.5 sm:grid sm:grid-cols-3"
          style={{
            backgroundColor: "var(--app-card)",
            borderColor: "var(--app-border)",
          }}
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[25px] px-4 text-sm font-medium transition ${
                  isLowVision || isVoice ? "min-h-[48px] sm:text-base" : ""
                }`}
                style={{
                  backgroundColor: active ? "#FFAE00" : "transparent",
                  color: active ? "#101010" : "var(--app-text)",
                }}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span className="sm:hidden">{tab.mobileLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {activeTab === "scan" && (
        <ScanLearnTab
          activeLesson={activeLesson}
          activeCheckResult={activeCheckResult}
          scanMode={scanMode}
          onScanModeChange={setScanMode}
          onLessonReady={handleLessonReady}
          onCheckWorkReady={handleCheckWorkReady}
          onStartViva={handleStartViva}
        />
      )}

      {activeTab === "viva" && hasUnlockedSteps && (
        <VivaTab
          activeLesson={derivedVivaLesson}
          autoStartSignal={vivaAutoStartSignal}
          onMasteryUpdated={() => setDashboardRefreshKey((k) => k + 1)}
        />
      )}

      {activeTab === "mastery" && hasUnlockedSteps && (
        <MasteryDashboardTab
          refreshKey={dashboardRefreshKey}
          onOpenSession={handleOpenSession}
          onStartVivaFromTopic={handleStartViva}
          onStartFirstLesson={() => switchTab("scan")}
        />
      )}
    </div>
  );
}
