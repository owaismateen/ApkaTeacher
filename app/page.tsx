"use client";

import React, { useState } from "react";
import { BarChart3, Camera, Loader2, Mic } from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { MasteryDashboardTab } from "@/components/MasteryDashboardTab";
import { OnboardingCard } from "@/components/OnboardingCard";
import { ScanLearnTab, type ScanTabMode } from "@/components/ScanLearnTab";
import { VivaTab } from "@/components/VivaTab";
import type { CheckWorkResult, ScanLessonResult } from "@/types";

type WorkspaceTab = "scan" | "viva" | "mastery";

const TABS: Array<{
  id: WorkspaceTab;
  label: string;
  urduLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "scan",
    label: "Scan & Learn",
    urduLabel: "اسکین اور سبق",
    icon: Camera,
  },
  {
    id: "viva",
    label: "Spoken Urdu Viva",
    urduLabel: "اردو وائیوا",
    icon: Mic,
  },
  {
    id: "mastery",
    label: "Mastery & Revision",
    urduLabel: "کارکردگی اور دہرائی",
    icon: BarChart3,
  },
];

export default function HomePage() {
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

  const switchTab = (nextTab: WorkspaceTab) => {
    setActiveTab(nextTab);
    const meta = TABS.find((t) => t.id === nextTab);
    if (meta) {
      announce(`Switched to ${meta.label}`);
      if (isVoice) {
        void speakText(`${meta.urduLabel} کھل گیا ہے۔`, "ur");
      }
    }
  };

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
    switchTab("scan");
  };

  if (!isHydrated) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2
          className="h-7 w-7 animate-spin"
          style={{ color: "var(--app-accent)" }}
        />
      </div>
    );
  }

  if (!student) {
    return <OnboardingCard />;
  }

  return (
    <div className="space-y-5">
      <nav
        aria-label="Primary Workspace Navigation"
        className={`no-print grid gap-2 rounded-2xl p-1.5 ${
          isVoice ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-3"
        } ${isLowVision ? "border-4 border-[#FACC15]" : "border"}`}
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
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-xs font-bold transition sm:text-sm ${
                isLowVision || isVoice ? "min-h-[60px] text-base" : ""
              }`}
              style={{
                backgroundColor: active
                  ? "var(--app-accent)"
                  : "transparent",
                color: active ? "#09090B" : "var(--app-text)",
              }}
            >
              <Icon className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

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

      {activeTab === "viva" && (
        <VivaTab
          activeLesson={activeLesson}
          autoStartSignal={vivaAutoStartSignal}
          onMasteryUpdated={() => setDashboardRefreshKey((k) => k + 1)}
        />
      )}

      {activeTab === "mastery" && (
        <MasteryDashboardTab
          refreshKey={dashboardRefreshKey}
          onOpenSession={handleOpenSession}
          onStartVivaFromTopic={handleStartViva}
        />
      )}
    </div>
  );
}
