"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpenCheck,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileImage,
  FileText,
  Gauge,
  Globe,
  HelpCircle,
  Languages,
  Layers,
  Lightbulb,
  Loader2,
  Magnet,
  MessageCircle,
  Mic,
  Pause,
  Play,
  ShieldCheck,
  Sigma,
  Sparkles,
  Upload,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { formatStudyLevelLabel } from "@/components/AccessibilityBar";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { AskTeacherPanel } from "@/components/AskTeacherPanel";
import { TtsSpeakingWave } from "@/components/AudioVisualizer";
import {
  formatFileSize,
  parseStudyDocument,
} from "@/lib/documentParser";
import {
  exportCheckWorkReportPdf,
  exportLessonReportPdf,
} from "@/lib/pdfReport";
import {
  createSampleTextbookImage,
  SAMPLE_MISTAKE_PRESETS,
  SAMPLE_PRESETS,
  type SampleMistakeKey,
  type SamplePresetKey,
} from "@/lib/samplePages";
import type {
  CheckWorkResult,
  ScanLessonResult,
  TtsPlaybackSpeed,
} from "@/types";

export type ScanTabMode = "explain" | "check";

const SPEED_OPTIONS: TtsPlaybackSpeed[] = [0.85, 1, 1.15];

interface ScanLearnTabProps {
  activeLesson: ScanLessonResult | null;
  activeCheckResult: CheckWorkResult | null;
  scanMode: ScanTabMode;
  onScanModeChange: (nextMode: ScanTabMode) => void;
  onLessonReady: (lesson: ScanLessonResult) => void;
  onCheckWorkReady: (result: CheckWorkResult) => void;
  onStartViva: (lesson: ScanLessonResult) => void;
}

interface SelectedFileMeta {
  badge: "IMAGE" | "PDF" | "DOCX" | "PPTX" | "TXT" | "MD";
  name: string;
  sizeLabel: string;
  pageCount?: number;
  imageUrl?: string;
}

function highlightKeyTerms(text: string, terms: string[]) {
  if (!terms || terms.length === 0) {
    return text;
  }

  const escaped = terms
    .map((t) => t.trim())
    .filter((t) => t.length >= 3)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

  if (escaped.length === 0) {
    return text;
  }

  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    const isTerm = escaped.some(
      (term) => new RegExp(`^${term}$`, "i").test(part)
    );
    if (isTerm) {
      return (
        <mark
          key={`${part}-${idx}`}
          className="rounded px-1.5 py-0.5 font-semibold"
          style={{
            backgroundColor: "var(--app-accent)",
            color: "#09090B",
          }}
        >
          {part}
        </mark>
      );
    }
    return <React.Fragment key={`${part}-${idx}`}>{part}</React.Fragment>;
  });
}

function compressImageDataUrl(rawDataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 896;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function buildCheckSpeechText(result: CheckWorkResult): string {
  const firstMistake = result.mistakes_found[0];
  if (!firstMistake) {
    return result.summary_urdu;
  }
  return `${result.summary_urdu} ${firstMistake.why_it_is_wrong_urdu}`;
}

export function ScanLearnTab({
  activeLesson,
  activeCheckResult,
  scanMode,
  onScanModeChange,
  onLessonReady,
  onCheckWorkReady,
  onStartViva,
}: ScanLearnTabProps) {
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

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const imageUploadInputRef = useRef<HTMLInputElement | null>(null);
  const docUploadInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [selectedFile, setSelectedFile] = useState<SelectedFileMeta | null>(
    null
  );
  const [parsingStatus, setParsingStatus] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [urduScriptMode, setUrduScriptMode] = useState<"urdu" | "roman">("urdu");
  const [openAnswers, setOpenAnswers] = useState<Record<number, boolean>>({
    0: true,
  });
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false);

  const [problemStatement, setProblemStatement] = useState("");
  const [solutionText, setSolutionText] = useState("");
  const [revealedSteps, setRevealedSteps] = useState<Record<number, boolean>>(
    {}
  );
  const [mistakeLangView, setMistakeLangView] = useState<"urdu" | "english">(
    "urdu"
  );
  const [expandedSections, setExpandedSections] = useState<
    Record<number, boolean>
  >({ 0: true, 1: true });

  const isLowVision = mode === "low-vision";
  const isDyslexia = mode === "dyslexia";
  const isVoice = mode === "voice";

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsLiveCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setParsingStatus(null);
    setScanError(null);
  };

  const runScan = useCallback(
    async (payload: {
      imageBase64?: string;
      fileBase64?: string;
      mimeType?: string;
      sampleTopic?: string;
      extractedText?: string;
      fileName?: string;
      documentType?: string;
      pageCount?: number;
    }) => {
      if (!student) {
        return;
      }

      setScanError(null);
      setIsScanning(true);
      announce("Analyzing study material and preparing personalized Urdu summary.");

      try {
        const res = await fetch("/api/scan-lesson", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: student.id,
            studentName: student.name,
            board: student.board,
            grade: student.grade,
            studyLevel: student.grade,
            examFocus: student.board,
            ...payload,
          }),
        });

        const data = (await res.json()) as ScanLessonResult & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Failed to analyze study material.");
        }

        onLessonReady(data);
        setOpenAnswers({ 0: true, 1: true });
        if (data.deepChapter?.detailed_sections) {
          const initialSections: Record<number, boolean> = {};
          data.deepChapter.detailed_sections.forEach((_, i) => {
            initialSections[i] = i < 2;
          });
          setExpandedSections(initialSections);
        }
        announce(`Lesson ready: ${data.topicTitle} in ${data.subject}.`);

        if (data.explanationUrdu) {
          prefetchText(data.explanationUrdu, "ur", { emotion: "calm" });
        }
        if (data.deepChapter?.audio_recap_urdu) {
          prefetchText(data.deepChapter.audio_recap_urdu, "ur", {
            emotion: "calm",
          });
        }

        if (isVoice && data.explanationUrdu) {
          void speakText(data.explanationUrdu, "ur", { emotion: "calm" });
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to scan lesson.";
        setScanError(msg);
        announce(`Error: ${msg}`);
      } finally {
        setIsScanning(false);
        setParsingStatus(null);
      }
    },
    [announce, isVoice, onLessonReady, prefetchText, speakText, student]
  );

  const runCheckWork = useCallback(
    async (payload: {
      fileBase64?: string;
      mimeType?: string;
      solutionText?: string;
      problemStatement?: string;
      sampleKey?: SampleMistakeKey;
      extractedText?: string;
      fileName?: string;
      documentType?: string;
    }) => {
      if (!student) {
        return;
      }

      setScanError(null);
      setIsScanning(true);
      setRevealedSteps({});
      announce("Checking your solution step by step for mistakes.");

      try {
        const res = await fetch("/api/check-work", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: student.id,
            studentName: student.name,
            studyLevel: student.grade,
            examFocus: student.board,
            ...payload,
          }),
        });

        const data = (await res.json()) as CheckWorkResult & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Failed to check submitted work.");
        }

        onCheckWorkReady(data);
        announce(
          `Work checked: ${data.topic_title}. Accuracy ${data.accuracy_score} percent.`
        );

        if (data.summary_urdu) {
          prefetchText(buildCheckSpeechText(data), "ur", {
            emotion: data.verdict === "correct" ? "excited" : "empathetic",
          });
        }

        if (isVoice && data.summary_urdu) {
          void speakText(buildCheckSpeechText(data), "ur", {
            emotion: data.verdict === "correct" ? "excited" : "empathetic",
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to check work.";
        setScanError(msg);
        announce(`Error: ${msg}`);
      } finally {
        setIsScanning(false);
        setParsingStatus(null);
      }
    },
    [announce, isVoice, onCheckWorkReady, prefetchText, speakText, student]
  );

  const handleImageFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];
    if (
      file.type &&
      !allowedImageTypes.includes(file.type) &&
      !file.type.startsWith("image/")
    ) {
      setScanError(
        "Unsupported image format. Please upload a JPG, PNG, or WEBP image."
      );
      return;
    }

    setScanError(null);
    setParsingStatus("Compressing image...");

    const reader = new FileReader();
    reader.onload = async () => {
      const rawDataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawDataUrl) {
        setParsingStatus(null);
        return;
      }

      const compressedUrl = await compressImageDataUrl(rawDataUrl);
      const approxBytes = Math.round((compressedUrl.length * 3) / 4);
      setSelectedFile({
        badge: "IMAGE",
        name: file.name,
        sizeLabel: formatFileSize(approxBytes),
        imageUrl: compressedUrl,
      });
      setParsingStatus(null);

      if (scanMode === "check") {
        void runCheckWork({
          fileBase64: compressedUrl,
          mimeType: "image/jpeg",
          problemStatement: problemStatement.trim() || undefined,
          solutionText: solutionText.trim() || undefined,
        });
      } else {
        void runScan({
          imageBase64: compressedUrl,
          mimeType: "image/jpeg",
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setScanError(null);
    setParsingStatus("Preparing document...");

    try {
      const parsed = await parseStudyDocument(file, (status) => {
        setParsingStatus(status);
      });

      setSelectedFile({
        badge: parsed.documentType,
        name: parsed.fileName,
        sizeLabel: parsed.fileSizeLabel,
        pageCount: parsed.pageCount,
      });
      setParsingStatus(null);

      if (scanMode === "check") {
        if (parsed.kind === "pdf_inline") {
          void runCheckWork({
            fileBase64: parsed.fileBase64,
            mimeType: parsed.mimeType,
            fileName: parsed.fileName,
            documentType: parsed.documentType,
            problemStatement: problemStatement.trim() || undefined,
            solutionText: solutionText.trim() || undefined,
          });
        } else {
          void runCheckWork({
            extractedText: parsed.extractedText,
            fileName: parsed.fileName,
            documentType: parsed.documentType,
            problemStatement: problemStatement.trim() || undefined,
            solutionText: solutionText.trim() || undefined,
          });
        }
      } else if (parsed.kind === "pdf_inline") {
        void runScan({
          fileBase64: parsed.fileBase64,
          mimeType: parsed.mimeType,
          fileName: parsed.fileName,
          documentType: parsed.documentType,
        });
      } else {
        void runScan({
          extractedText: parsed.extractedText,
          fileName: parsed.fileName,
          documentType: parsed.documentType,
          pageCount: parsed.pageCount,
        });
      }
    } catch (err) {
      setParsingStatus(null);
      const msg =
        err instanceof Error ? err.message : "Failed to read document.";
      setScanError(msg);
      announce(msg);
    }
  };

  const handleSamplePreset = (key: SamplePresetKey) => {
    const preset = SAMPLE_PRESETS[key];
    const generatedImage = createSampleTextbookImage(key);
    if (generatedImage) {
      setSelectedFile({
        badge: "IMAGE",
        name: `${preset.subject} Sample Diagram.jpg`,
        sizeLabel: formatFileSize(Math.round((generatedImage.length * 3) / 4)),
        imageUrl: generatedImage,
      });
      void runScan({
        imageBase64: generatedImage,
        mimeType: "image/jpeg",
      });
    } else {
      setSelectedFile(null);
      void runScan({ sampleTopic: preset.sampleTopic });
    }
  };

  const handleSampleMistakePreset = (key: SampleMistakeKey) => {
    const preset = SAMPLE_MISTAKE_PRESETS[key];
    setSelectedFile(null);
    setProblemStatement(preset.problemStatement);
    setSolutionText(preset.solutionText);
    void runCheckWork({
      sampleKey: key,
      problemStatement: preset.problemStatement,
      solutionText: preset.solutionText,
    });
  };

  const handleCheckTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!solutionText.trim()) {
      setScanError(
        "Please paste your written solution or code, or upload an image or document."
      );
      return;
    }
    setSelectedFile(null);
    void runCheckWork({
      problemStatement: problemStatement.trim() || undefined,
      solutionText: solutionText.trim(),
    });
  };

  const openLiveCamera = async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      cameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setIsLiveCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 50);
    } catch {
      cameraInputRef.current?.click();
    }
  };

  const captureFromLiveCamera = async () => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const rawW = video.videoWidth || 1280;
    const rawH = video.videoHeight || 720;
    const maxDim = 896;
    const scale = Math.min(1, maxDim / Math.max(rawW, rawH));

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rawW * scale));
    canvas.height = Math.max(1, Math.round(rawH * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    stopCameraStream();
    setSelectedFile({
      badge: "IMAGE",
      name: "Captured Photo.jpg",
      sizeLabel: formatFileSize(Math.round((dataUrl.length * 3) / 4)),
      imageUrl: dataUrl,
    });
    if (scanMode === "check") {
      void runCheckWork({
        fileBase64: dataUrl,
        mimeType: "image/jpeg",
        problemStatement: problemStatement.trim() || undefined,
        solutionText: solutionText.trim() || undefined,
      });
    } else {
      void runScan({ imageBase64: dataUrl, mimeType: "image/jpeg" });
    }
  };

  const handleToggleAudio = useCallback(() => {
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    if (scanMode === "check" && activeCheckResult) {
      void speakText(buildCheckSpeechText(activeCheckResult), "ur", {
        emotion:
          activeCheckResult.verdict === "correct" ? "excited" : "empathetic",
      });
      return;
    }
    if (scanMode === "explain" && activeLesson) {
      void speakText(activeLesson.explanationUrdu, "ur", { emotion: "calm" });
    }
  }, [
    activeCheckResult,
    activeLesson,
    isSpeaking,
    scanMode,
    speakText,
    stopSpeaking,
  ]);

  const handlePracticeMistakeInViva = () => {
    if (!activeCheckResult) {
      return;
    }
    const mistakeSummary = activeCheckResult.mistakes_found
      .map(
        (m) =>
          `${m.step_or_line}: wrote "${m.student_wrote}" — Issue: ${m.why_it_is_wrong_english} (Fix: ${m.corrected_step})`
      )
      .join("\n");

    const vivaLesson: ScanLessonResult = {
      sessionId: activeCheckResult.sessionId || "",
      subject: activeCheckResult.subject,
      topicTitle: activeCheckResult.topic_title,
      explanationUrdu: activeCheckResult.summary_urdu,
      explanationUrduChunks: [activeCheckResult.summary_urdu],
      explanationRomanUrdu: activeCheckResult.summary_roman_urdu,
      explanationEnglish: `Diagnosed Check My Work session (Accuracy: ${activeCheckResult.accuracy_score}%).
Weak concepts: ${activeCheckResult.weak_concepts.join(", ") || "None"}.
Detected mistakes to quiz the student on immediately:
${mistakeSummary || activeCheckResult.summary_english}
Revision tip: ${activeCheckResult.quick_revision_tip}`,
      keyTerms: activeCheckResult.weak_concepts,
      diagramBreakdown: [],
      boardQuestions: [],
      citations: [],
      createdAt: new Date().toISOString(),
    };
    onStartViva(vivaLesson);
  };

  useEffect(() => {
    const hasAudioContent =
      (scanMode === "explain" && Boolean(activeLesson)) ||
      (scanMode === "check" && Boolean(activeCheckResult));
    if (!isVoice || !hasAudioContent) {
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
        handleToggleAudio();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCheckResult, activeLesson, handleToggleAudio, isVoice, scanMode]);

  const cardClass = `rounded-2xl p-4 sm:p-5 ${
    isLowVision ? "border-4 border-[#FACC15]" : "border"
  }`;

  const verdictBadgeMeta = (verdict: CheckWorkResult["verdict"]) => {
    if (verdict === "correct") {
      return {
        label: "All Correct",
        bg: "#10B981",
        text: "#09090B",
      };
    }
    if (verdict === "partially_correct") {
      return {
        label: "Almost There",
        bg: "#F59E0B",
        text: "#09090B",
      };
    }
    return {
      label: "Needs Fix",
      bg: "#EF4444",
      text: "#FFFFFF",
    };
  };

  const isBusy = isScanning || Boolean(parsingStatus);

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Study Mode Toggle"
        className={`grid grid-cols-2 gap-2 rounded-2xl p-1.5 ${
          isLowVision ? "border-4 border-[#FACC15]" : "border"
        }`}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={scanMode === "explain"}
          onClick={() => {
            setScanError(null);
            onScanModeChange("explain");
            announce("Explain This Topic mode selected.");
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-xs font-bold transition sm:text-sm ${
            isLowVision || isVoice ? "min-h-[56px] text-base" : ""
          }`}
          style={{
            backgroundColor:
              scanMode === "explain" ? "var(--app-accent)" : "transparent",
            color: scanMode === "explain" ? "#09090B" : "var(--app-text)",
          }}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>Explain This Topic</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={scanMode === "check"}
          onClick={() => {
            setScanError(null);
            onScanModeChange("check");
            announce("Check My Work mistake detector mode selected.");
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-xs font-bold transition sm:text-sm ${
            isLowVision || isVoice ? "min-h-[56px] text-base" : ""
          }`}
          style={{
            backgroundColor:
              scanMode === "check"
                ? "var(--app-accent-secondary)"
                : "transparent",
            color: scanMode === "check" ? "#09090B" : "var(--app-text)",
          }}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Check My Work</span>
        </button>
      </div>

      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold sm:text-xl">
              {scanMode === "check"
                ? "Check My Work — Mistake Detector"
                : "Scan Notes, Photos, or Study Documents"}
            </h2>
            <p className="text-sm" style={{ color: "var(--app-muted)" }}>
              {scanMode === "check"
                ? "Upload a photo/document of your math, physics, circuits, or paste code. Aapka Teacher pinpoints exact errors in Urdu & English."
                : `Choose Camera / Photo Upload or Document Upload (PDF, DOCX, PPTX, TXT, MD up to 20 MB) for ${formatStudyLevelLabel(student?.grade)}.`}
            </p>
          </div>
          {isVoice && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
              style={{
                backgroundColor: "var(--app-accent)",
                color: "#09090B",
              }}
            >
              <Volume2 className="h-3.5 w-3.5" />
              Press Space to Play/Pause Urdu Audio
            </span>
          )}
        </div>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={handleImageFileSelected}
          className="hidden"
        />
        <input
          ref={imageUploadInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleImageFileSelected}
          className="hidden"
        />
        <input
          ref={docUploadInputRef}
          type="file"
          accept=".pdf,.docx,.doc,.pptx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown"
          onChange={handleDocumentFileSelected}
          className="hidden"
        />

        <div
          className={`grid gap-3 ${
            isVoice ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"
          }`}
        >
          <div
            className={`flex flex-col justify-between rounded-2xl p-4 ${
              isLowVision ? "border-2 border-[#FACC15]" : "border"
            }`}
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
            }}
          >
            <div>
              <div className="flex items-center gap-2">
                <Camera
                  className="h-4 w-4"
                  style={{ color: "var(--app-accent)" }}
                />
                <h3 className="text-sm font-bold sm:text-base">
                  1. Camera / Photo Upload
                </h3>
              </div>
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--app-muted)" }}
              >
                JPG, PNG, WEBP • Auto-compressed for fast mobile analysis
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void openLiveCamera()}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition disabled:opacity-60 sm:text-sm ${
                  isLowVision || isVoice ? "min-h-[54px] text-base" : ""
                }`}
                style={{
                  backgroundColor: "var(--app-accent)",
                  color: "#09090B",
                }}
              >
                <Camera className="h-4 w-4 shrink-0" />
                <span>Camera</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => imageUploadInputRef.current?.click()}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition disabled:opacity-60 sm:text-sm ${
                  isLowVision || isVoice ? "min-h-[54px] border-2 text-base" : ""
                }`}
                style={{
                  backgroundColor: "var(--app-card)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <FileImage className="h-4 w-4 shrink-0" />
                <span>Photo</span>
              </button>
            </div>
          </div>

          <div
            className={`flex flex-col justify-between rounded-2xl p-4 ${
              isLowVision ? "border-2 border-[#FACC15]" : "border"
            }`}
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
            }}
          >
            <div>
              <div className="flex items-center gap-2">
                <FileText
                  className="h-4 w-4"
                  style={{ color: "var(--app-accent-secondary)" }}
                />
                <h3 className="text-sm font-bold sm:text-base">
                  2. Study Document Upload
                </h3>
              </div>
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--app-muted)" }}
              >
                PDF, Word (.docx), PowerPoint (.pptx), Notes (.txt, .md) • Up to
                20 MB
              </p>
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => docUploadInputRef.current?.click()}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition disabled:opacity-60 sm:text-sm ${
                isLowVision || isVoice ? "min-h-[54px] text-base" : ""
              }`}
              style={{
                backgroundColor: "var(--app-accent-secondary)",
                color: "#09090B",
              }}
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Upload Document (Up to 20 MB)</span>
            </button>
          </div>
        </div>

        {scanMode === "explain" ? (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleSamplePreset("cs")}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition disabled:opacity-60 sm:text-sm ${
                isLowVision || isVoice ? "min-h-[54px] border-2" : "border"
              }`}
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-accent-secondary)",
                color: "var(--app-accent-secondary)",
              }}
            >
              <Cpu className="h-4 w-4 shrink-0" />
              <span>{SAMPLE_PRESETS.cs.label}</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleSamplePreset("physics")}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition disabled:opacity-60 sm:text-sm ${
                isLowVision || isVoice ? "min-h-[54px] border-2" : "border"
              }`}
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-accent-secondary)",
                color: "var(--app-accent-secondary)",
              }}
            >
              <Magnet className="h-4 w-4 shrink-0" />
              <span>{SAMPLE_PRESETS.physics.label}</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSampleMistakePreset("math_mistake")}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition disabled:opacity-60 sm:text-sm ${
                  isLowVision || isVoice ? "min-h-[54px] border-2" : "border"
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-accent-secondary)",
                  color: "var(--app-accent-secondary)",
                }}
              >
                <Sigma className="h-4 w-4 shrink-0" />
                <span>{SAMPLE_MISTAKE_PRESETS.math_mistake.label}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSampleMistakePreset("code_mistake")}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition disabled:opacity-60 sm:text-sm ${
                  isLowVision || isVoice ? "min-h-[54px] border-2" : "border"
                }`}
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-accent-secondary)",
                  color: "var(--app-accent-secondary)",
                }}
              >
                <Code2 className="h-4 w-4 shrink-0" />
                <span>{SAMPLE_MISTAKE_PRESETS.code_mistake.label}</span>
              </button>
            </div>

            <form onSubmit={handleCheckTextSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="check-problem-statement"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Optional: Question or Problem Statement
                </label>
                <input
                  id="check-problem-statement"
                  type="text"
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  disabled={isBusy}
                  placeholder="e.g. Find derivative of (3x^2 - 5)^4 or Binary Search target index"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none ${
                    isLowVision ? "border-2 text-lg min-h-[52px]" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="check-solution-text"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Paste Your Solution, Derivation, or Code
                </label>
                <textarea
                  id="check-solution-text"
                  rows={5}
                  value={solutionText}
                  onChange={(e) => setSolutionText(e.target.value)}
                  disabled={isBusy}
                  placeholder="Paste your math steps, physics derivation, written answer, or C++/JavaScript/Python code here..."
                  className={`w-full rounded-xl border px-3.5 py-3 font-mono text-xs outline-none sm:text-sm ${
                    isLowVision ? "border-2 text-base" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={isBusy || !solutionText.trim()}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 font-bold transition disabled:opacity-50 ${
                  isLowVision || isVoice
                    ? "min-h-[60px] text-lg"
                    : "text-sm sm:text-base"
                }`}
                style={{
                  backgroundColor: "var(--app-accent-secondary)",
                  color: "#09090B",
                }}
              >
                {isScanning ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Checking Step-by-Step...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-5 w-5" />
                    <span>Check My Work for Mistakes</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {isLiveCameraOpen && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-amber-500/60 bg-black p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-400">
                Align page or diagram inside frame
              </span>
              <button
                type="button"
                onClick={stopCameraStream}
                aria-label="Close Camera"
                className="rounded-lg p-1 text-zinc-300 hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <video
              ref={videoRef}
              playsInline
              muted
              className="max-h-72 w-full rounded-xl object-cover"
            />
            <button
              type="button"
              onClick={() => void captureFromLiveCamera()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 font-bold text-zinc-950"
            >
              <Camera className="h-5 w-5" />
              <span>
                {scanMode === "check" ? "Snap & Check Work" : "Snap & Analyze"}
              </span>
            </button>
          </div>
        )}

        {parsingStatus && (
          <div
            className="mt-4 flex items-center gap-3 rounded-xl border p-4"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-accent)",
            }}
          >
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: "var(--app-accent)" }}
            />
            <p className="text-sm font-semibold">{parsingStatus}</p>
          </div>
        )}

        {selectedFile && (
          <div
            className="mt-4 overflow-hidden rounded-xl border"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-accent)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: "var(--app-accent)",
                    color: "#09090B",
                  }}
                >
                  {selectedFile.badge}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs" style={{ color: "var(--app-muted)" }}>
                    {selectedFile.sizeLabel}
                    {selectedFile.pageCount
                      ? ` • ${selectedFile.pageCount} ${
                          selectedFile.badge === "PPTX" ? "slides" : "pages"
                        }`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isScanning && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>
                      {scanMode === "check" ? "Checking..." : "Analyzing..."}
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearSelectedFile}
                  aria-label="Remove selected file"
                  className="rounded-lg border p-1.5 transition"
                  style={{
                    backgroundColor: "var(--app-card)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {selectedFile.imageUrl && (
              <img
                src={selectedFile.imageUrl}
                alt="Selected study image preview"
                className="max-h-60 w-full border-t bg-zinc-950/60 object-contain"
                style={{ borderColor: "var(--app-border)" }}
              />
            )}
          </div>
        )}

        {isScanning && !selectedFile && !parsingStatus && (
          <div
            className="mt-4 flex items-center gap-3 rounded-xl border p-4"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-accent)",
            }}
          >
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: "var(--app-accent)" }}
            />
            <p className="text-sm font-medium">
              {scanMode === "check"
                ? "Inspecting each step, pinpointing errors, and updating Mastery Tracker..."
                : "Preparing Urdu explanation and tailored practice questions..."}
            </p>
          </div>
        )}

        {scanError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-500/60 bg-red-500/10 px-4 py-3 text-sm text-red-400"
          >
            {scanError}
          </div>
        )}
      </section>

      {scanMode === "check" && activeCheckResult && (
        <div className="space-y-5">
          <section
            className={cardClass}
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: verdictBadgeMeta(
                        activeCheckResult.verdict
                      ).bg,
                      color: verdictBadgeMeta(activeCheckResult.verdict).text,
                    }}
                  >
                    {verdictBadgeMeta(activeCheckResult.verdict).label}
                  </span>
                  <span
                    className="rounded-full px-3 py-1 text-xs font-bold"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      color: "var(--app-accent)",
                    }}
                  >
                    {activeCheckResult.accuracy_score}% Accuracy
                  </span>
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
                    style={{
                      borderColor: "var(--app-border)",
                      color: "var(--app-muted)",
                    }}
                  >
                    {activeCheckResult.subject}
                  </span>
                </div>
                <h3 className="mt-2 text-xl font-bold sm:text-2xl">
                  {activeCheckResult.topic_title}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                    isLowVision || isVoice ? "min-h-[54px] text-base" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-accent-secondary)",
                    color: "#09090B",
                  }}
                >
                  {isSpeaking ? (
                    <>
                      <Pause className="h-4 w-4 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      <span>Listen in Urdu</span>
                    </>
                  )}
                  <TtsSpeakingWave
                    isSpeaking={isSpeaking}
                    mode={mode}
                    compact
                  />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setUrduScriptMode((prev) =>
                      prev === "urdu" ? "roman" : "urdu"
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold sm:text-sm ${
                    isLowVision ? "min-h-[54px] border-2" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <Languages className="h-4 w-4" />
                  <span>
                    {urduScriptMode === "urdu" ? "Roman Urdu" : "اردو رسم الخط"}
                  </span>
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
                  onClick={() =>
                    exportCheckWorkReportPdf(activeCheckResult, student)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold sm:text-sm ${
                    isLowVision ? "min-h-[54px] border-2" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-accent)",
                    color: "var(--app-accent)",
                  }}
                >
                  <Download className="h-4 w-4" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>

            {activeCheckResult.dbUpdated && (
              <div
                aria-live="polite"
                className="mt-4 rounded-xl border-2 border-emerald-500/70 bg-emerald-500/10 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 sm:text-sm">
                    <Database className="h-4 w-4" />
                    Mastery Tracker Updated Automatically
                  </span>
                  <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-xs font-bold text-zinc-950">
                    Saved to Supabase ({activeCheckResult.accuracy_score}%)
                  </span>
                </div>
                {activeCheckResult.weak_concepts.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-amber-300">
                      Logged Weak Concepts:
                    </span>
                    {activeCheckResult.weak_concepts.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-200"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-4 space-y-3">
              {urduScriptMode === "urdu" ? (
                <div
                  dir="rtl"
                  className={`urdu-text rounded-xl border p-4 text-right ${
                    isDyslexia
                      ? "border-2 text-lg leading-loose tracking-wide"
                      : isLowVision
                        ? "border-2 text-xl"
                        : "text-base sm:text-lg"
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  {activeCheckResult.summary_urdu}
                </div>
              ) : (
                <div
                  className={`rounded-xl border p-4 ${
                    isDyslexia
                      ? "text-base leading-loose tracking-wide"
                      : "text-sm sm:text-base"
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  {activeCheckResult.summary_roman_urdu}
                </div>
              )}

              <div
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: "var(--app-accent)" }}
                >
                  Diagnostic Summary (English)
                </span>
                <p className="mt-1 text-sm sm:text-base">
                  {activeCheckResult.summary_english}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handlePracticeMistakeInViva}
              className={`mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl px-5 py-4 font-bold transition ${
                isLowVision || isVoice ? "min-h-[64px] text-lg" : "text-base"
              }`}
              style={{
                backgroundColor: "var(--app-accent)",
                color: "#09090B",
              }}
            >
              <Mic className="h-5 w-5" />
              <span>Practice This Mistake in Spoken Urdu Viva</span>
            </button>
          </section>

          {activeCheckResult.what_you_did_right.length > 0 && (
            <section className="rounded-2xl border-2 border-emerald-500/60 bg-emerald-500/10 p-4 sm:p-5">
              <h4 className="mb-2.5 flex items-center gap-2 text-base font-bold text-emerald-300 sm:text-lg">
                <CheckCircle2 className="h-5 w-5" />
                <span>What You Did Right</span>
              </h4>
              <ul className="space-y-2">
                {activeCheckResult.what_you_did_right.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-sm sm:text-base"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            className={cardClass}
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-2 text-base font-bold sm:text-lg">
                <AlertCircle className="h-5 w-5 text-amber-400" />
                <span>
                  Exact Mistakes Pinpointed (
                  {activeCheckResult.mistakes_found.length})
                </span>
              </h4>

              <button
                type="button"
                onClick={() =>
                  setMistakeLangView((prev) =>
                    prev === "urdu" ? "english" : "urdu"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <Languages className="h-3.5 w-3.5" />
                <span>
                  {mistakeLangView === "urdu" ? "Show English" : "اردو دیکھیں"}
                </span>
              </button>
            </div>

            {activeCheckResult.mistakes_found.length === 0 ? (
              <div
                className="rounded-xl border p-4 text-sm"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                No conceptual or syntax mistakes detected! Try a Spoken Urdu Viva
                to lock in 100% mastery.
              </div>
            ) : (
              <div className="space-y-4">
                {activeCheckResult.mistakes_found.map((mistake, idx) => {
                  const isRevealed = Boolean(revealedSteps[idx]);
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border p-4"
                      style={{
                        backgroundColor: "var(--app-card-elevated)",
                        borderColor: "var(--app-border)",
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="rounded-md px-2.5 py-1 text-xs font-bold"
                          style={{
                            backgroundColor: "var(--app-accent)",
                            color: "#09090B",
                          }}
                        >
                          {mistake.step_or_line}
                        </span>
                      </div>

                      <div className="mt-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-red-400">
                          You Wrote
                        </span>
                        <p className="mt-1 whitespace-pre-wrap font-mono text-xs sm:text-sm">
                          {mistake.student_wrote}
                        </p>
                      </div>

                      <div className="mt-3 space-y-2">
                        {mistakeLangView === "urdu" ? (
                          <p
                            dir="rtl"
                            className={`urdu-text text-right ${
                              isDyslexia
                                ? "text-lg leading-loose tracking-wide"
                                : "text-sm sm:text-base"
                            }`}
                          >
                            {mistake.why_it_is_wrong_urdu}
                          </p>
                        ) : (
                          <p className="text-sm sm:text-base">
                            {mistake.why_it_is_wrong_english}
                          </p>
                        )}
                        {mistakeLangView === "urdu" && (
                          <p
                            className="text-xs sm:text-sm"
                            style={{ color: "var(--app-muted)" }}
                          >
                            {mistake.why_it_is_wrong_english}
                          </p>
                        )}
                      </div>

                      <div
                        className="mt-3 rounded-lg border-l-4 p-3"
                        style={{
                          backgroundColor: "var(--app-card)",
                          borderColor: "var(--app-accent)",
                        }}
                      >
                        <p
                          className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                          style={{ color: "var(--app-accent)" }}
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          Guided Hint (Try Fixing First)
                        </p>
                        <p dir="rtl" className="urdu-text text-right text-sm">
                          {mistake.guided_hint_urdu}
                        </p>
                      </div>

                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedSteps((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          aria-expanded={isRevealed}
                          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                            isLowVision ? "min-h-[48px] border-2" : ""
                          }`}
                          style={{
                            backgroundColor: "var(--app-card)",
                            borderColor: "var(--app-accent-secondary)",
                            color: "var(--app-accent-secondary)",
                          }}
                        >
                          {isRevealed ? (
                            <>
                              <EyeOff className="h-4 w-4" />
                              <span>Hide Corrected Step</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-4 w-4" />
                              <span>Reveal Corrected Step</span>
                            </>
                          )}
                        </button>

                        {isRevealed && (
                          <div className="mt-2.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 p-3">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                              Corrected Step
                            </span>
                            <p className="mt-1 whitespace-pre-wrap font-mono text-xs text-emerald-100 sm:text-sm">
                              {mistake.corrected_step}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeCheckResult.quick_revision_tip && (
              <div
                className="mt-4 flex items-start gap-2.5 rounded-xl border p-3.5"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-accent)",
                }}
              >
                <Lightbulb
                  className="mt-0.5 h-5 w-5 shrink-0"
                  style={{ color: "var(--app-accent)" }}
                />
                <div>
                  <p
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: "var(--app-accent)" }}
                  >
                    Quick Revision Tip
                  </p>
                  <p className="mt-0.5 text-sm">
                    {activeCheckResult.quick_revision_tip}
                  </p>
                </div>
              </div>
            )}
          </section>

          <AskTeacherPanel
            subject={activeCheckResult.subject}
            topicTitle={activeCheckResult.topic_title}
            topicContext={`${activeCheckResult.summary_english}\nWeak concepts: ${activeCheckResult.weak_concepts.join(", ")}\nRevision tip: ${activeCheckResult.quick_revision_tip}`}
            quickPrompts={[
              "Why did my step fail? Explain simply in Urdu",
              "Show me a similar solved example step by step",
              "How do I avoid this mistake in exams?",
            ]}
          />
        </div>
      )}

      {scanMode === "explain" && activeLesson && (
        <div className="space-y-5">
          <section
            className={cardClass}
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--app-accent)",
                      color: "#09090B",
                    }}
                  >
                    {activeLesson.subject}
                  </span>
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
                    style={{
                      borderColor: "var(--app-border)",
                      color: "var(--app-muted)",
                    }}
                  >
                    {formatStudyLevelLabel(student?.grade)} • {student?.board}
                  </span>
                </div>
                <h3 className="mt-2 text-xl font-bold sm:text-2xl">
                  {activeLesson.topicTitle}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                    isLowVision || isVoice ? "min-h-[54px] text-base" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-accent-secondary)",
                    color: "#09090B",
                  }}
                >
                  {isSpeaking ? (
                    <>
                      <Pause className="h-4 w-4 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      <span>Listen in Urdu</span>
                    </>
                  )}
                  <TtsSpeakingWave
                    isSpeaking={isSpeaking}
                    mode={mode}
                    compact
                  />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setUrduScriptMode((prev) =>
                      prev === "urdu" ? "roman" : "urdu"
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold sm:text-sm ${
                    isLowVision ? "min-h-[54px] border-2" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <Languages className="h-4 w-4" />
                  <span>
                    {urduScriptMode === "urdu" ? "Roman Urdu" : "اردو رسم الخط"}
                  </span>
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
                  onClick={() => exportLessonReportPdf(activeLesson, student)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold sm:text-sm ${
                    isLowVision ? "min-h-[54px] border-2" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-accent)",
                    color: "var(--app-accent)",
                  }}
                >
                  <Download className="h-4 w-4" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: "var(--app-accent)" }}
                >
                  {urduScriptMode === "urdu"
                    ? "Urdu Explanation (آسان اردو وضاحت)"
                    : "Roman Urdu Explanation"}
                </span>
                <TtsSpeakingWave isSpeaking={isSpeaking} mode={mode} />
              </div>

              {urduScriptMode === "urdu" ? (
                <div className="space-y-2.5">
                  {activeLesson.explanationUrduChunks.map((chunk, idx) => (
                    <div
                      key={idx}
                      dir="rtl"
                      className={`urdu-text rounded-xl p-4 text-right ${
                        isDyslexia
                          ? "border-2 text-lg leading-loose tracking-wide"
                          : isLowVision
                            ? "border-2 text-xl"
                            : "border text-base sm:text-lg"
                      }`}
                      style={{
                        backgroundColor: "var(--app-card-elevated)",
                        borderColor: "var(--app-border)",
                      }}
                    >
                      {chunk}
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={`rounded-xl border p-4 ${
                    isDyslexia
                      ? "text-base leading-loose tracking-wide"
                      : "text-sm sm:text-base"
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  {highlightKeyTerms(
                    activeLesson.explanationRomanUrdu,
                    activeLesson.keyTerms
                  )}
                </div>
              )}
            </div>

            <div
              className="mt-4 rounded-xl border p-4"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
              }}
            >
              <span
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: "var(--app-accent-secondary)" }}
              >
                Deep English Summary & Key Takeaways
              </span>
              <p
                className={`mt-1.5 ${
                  isDyslexia
                    ? "leading-loose tracking-wide"
                    : "text-sm sm:text-base"
                }`}
              >
                {highlightKeyTerms(
                  activeLesson.explanationEnglish,
                  activeLesson.keyTerms
                )}
              </p>

              {activeLesson.keyTerms.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {activeLesson.keyTerms.map((term) => (
                    <span
                      key={term}
                      className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: "var(--app-card)",
                        borderColor: "var(--app-accent)",
                        color: "var(--app-accent)",
                      }}
                    >
                      {term}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onStartViva(activeLesson)}
              className={`mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl px-5 py-4 font-bold transition ${
                isLowVision || isVoice ? "min-h-[64px] text-lg" : "text-base"
              }`}
              style={{
                backgroundColor: "var(--app-accent)",
                color: "#09090B",
              }}
            >
              <Mic className="h-5 w-5" />
              <span>Start Urdu Viva on This Topic</span>
            </button>
          </section>

          {activeLesson.deepChapter?.isDeepChapter && (
            <section
              className={cardClass}
              style={{
                backgroundColor: "var(--app-card)",
                borderColor: "var(--app-border)",
              }}
            >
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--app-accent)",
                      color: "#09090B",
                    }}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Deep Chapter Summary Mode
                  </span>
                  <h4 className="mt-1.5 text-base font-bold sm:text-xl">
                    Complete Chapter Roadmap &amp; Section Breakdown
                  </h4>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      isSpeaking
                        ? stopSpeaking()
                        : void speakText(
                            activeLesson.deepChapter?.audio_recap_urdu || "",
                            "ur",
                            { emotion: "calm" }
                          )
                    }
                    className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold sm:text-sm"
                    style={{
                      backgroundColor: "var(--app-accent-secondary)",
                      color: "#09090B",
                    }}
                  >
                    {isSpeaking ? (
                      <>
                        <Pause className="h-3.5 w-3.5 fill-current" />
                        <span>Pause Recap</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Play 60s Urdu Recap</span>
                      </>
                    )}
                    <TtsSpeakingWave
                      isSpeaking={isSpeaking}
                      mode={mode}
                      compact
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const total =
                        activeLesson.deepChapter?.detailed_sections.length ?? 0;
                      const anyClosed = Array.from(
                        { length: total },
                        (_, i) => !expandedSections[i]
                      ).some(Boolean);
                      const nextMap: Record<number, boolean> = {};
                      for (let i = 0; i < total; i++) {
                        nextMap[i] = anyClosed;
                      }
                      setExpandedSections(nextMap);
                    }}
                    className="rounded-xl border px-3 py-2 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                      color: "var(--app-text)",
                    }}
                  >
                    {Array.from(
                      {
                        length:
                          activeLesson.deepChapter.detailed_sections.length,
                      },
                      (_, i) => !expandedSections[i]
                    ).some(Boolean)
                      ? "Expand All"
                      : "Collapse All"}
                  </button>
                </div>
              </div>

              <div
                className="mb-4 rounded-xl border p-4"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                }}
              >
                <p
                  dir="rtl"
                  className={`urdu-text text-right ${
                    isDyslexia
                      ? "text-lg leading-loose tracking-wide"
                      : "text-base"
                  }`}
                >
                  {activeLesson.deepChapter.chapter_overview_urdu}
                </p>
                <p
                  className="mt-2 border-t pt-2 text-sm"
                  style={{
                    borderColor: "var(--app-border)",
                    color: "var(--app-muted)",
                  }}
                >
                  {activeLesson.deepChapter.chapter_overview_english}
                </p>
              </div>

              {activeLesson.deepChapter.high_yield_takeaways.length > 0 && (
                <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    High-Yield Exam Takeaways
                  </p>
                  <ul className="space-y-1.5 text-sm">
                    {activeLesson.deepChapter.high_yield_takeaways.map(
                      (point, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                          <span>{point}</span>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              )}

              <div className="space-y-3">
                {activeLesson.deepChapter.detailed_sections.map((sec, idx) => {
                  const isSecOpen = Boolean(expandedSections[idx]);
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border p-4"
                      style={{
                        backgroundColor: "var(--app-card-elevated)",
                        borderColor: "var(--app-border)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span
                            className="inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                            style={{
                              borderColor: "var(--app-border)",
                              color: "var(--app-accent)",
                            }}
                          >
                            {sec.source_reference}
                          </span>
                          <h5 className="text-base font-bold">
                            {idx + 1}. {sec.heading}
                          </h5>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSections((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          aria-expanded={isSecOpen}
                          className="shrink-0 rounded-lg border p-2"
                          style={{ borderColor: "var(--app-border)" }}
                        >
                          {isSecOpen ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {isSecOpen && (
                        <div className="mt-3 space-y-3 border-t pt-3" style={{ borderColor: "var(--app-border)" }}>
                          {sec.important_formula_or_rule && (
                            <div
                              className="rounded-lg border-l-4 p-2.5 text-xs font-semibold sm:text-sm"
                              style={{
                                backgroundColor: "var(--app-card)",
                                borderColor: "var(--app-accent)",
                              }}
                            >
                              Key Rule / Formula: {sec.important_formula_or_rule}
                            </div>
                          )}

                          <div className="space-y-1.5">
                            {sec.key_points_urdu.map((uPt, uIdx) => (
                              <p
                                key={uIdx}
                                dir="rtl"
                                className="urdu-text text-right text-sm sm:text-base"
                              >
                                • {uPt}
                              </p>
                            ))}
                          </div>

                          <ul
                            className="list-disc space-y-1 pl-5 text-xs sm:text-sm"
                            style={{ color: "var(--app-muted)" }}
                          >
                            {sec.key_points_english.map((ePt, eIdx) => (
                              <li key={eIdx}>{ePt}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {activeLesson.diagramBreakdown.length > 0 && (
            <section
              className={cardClass}
              style={{
                backgroundColor: "var(--app-card)",
                borderColor: "var(--app-border)",
              }}
            >
              <h4 className="mb-3 flex items-center gap-2 text-base font-bold sm:text-lg">
                <Sparkles
                  className="h-5 w-5"
                  style={{ color: "var(--app-accent)" }}
                />
                <span>Diagram & Concept Breakdown</span>
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {activeLesson.diagramBreakdown.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border p-3.5"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <p
                      className="text-sm font-bold"
                      style={{ color: "var(--app-accent)" }}
                    >
                      {item.label}
                    </p>
                    <p dir="rtl" className="urdu-text mt-1 text-right text-sm">
                      {item.roleUrdu}
                    </p>
                    <p
                      className="mt-1 text-xs sm:text-sm"
                      style={{ color: "var(--app-muted)" }}
                    >
                      {item.roleEnglish}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section
            className={cardClass}
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-2 text-base font-bold sm:text-lg">
                <BookOpenCheck
                  className="h-5 w-5"
                  style={{ color: "var(--app-accent-secondary)" }}
                />
                <span>Tailored Practice Questions & Exam Prep</span>
              </h4>
              <span
                className="text-xs font-medium"
                style={{ color: "var(--app-muted)" }}
              >
                {student?.board}
              </span>
            </div>

            <div className="space-y-3">
              {activeLesson.boardQuestions.map((q, idx) => {
                const isOpen = Boolean(openAnswers[idx]);
                const typeLabel =
                  q.type === "mcq"
                    ? "MCQ"
                    : q.type === "analytical"
                      ? "Analytical"
                      : q.type === "long"
                        ? "Long"
                        : "Short";
                return (
                  <div
                    key={idx}
                    className="rounded-xl border p-4"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded-md px-2 py-0.5 text-xs font-bold"
                            style={{
                              backgroundColor:
                                q.type === "long" || q.type === "analytical"
                                  ? "var(--app-accent)"
                                  : "var(--app-accent-secondary)",
                              color: "#09090B",
                            }}
                          >
                            {q.marks} {q.marks === 1 ? "Mark" : "Marks"} (
                            {typeLabel})
                          </span>
                          {q.boardReference && (
                            <span
                              className="text-xs"
                              style={{ color: "var(--app-muted)" }}
                            >
                              {q.boardReference}
                            </span>
                          )}
                          {q.source && (
                            q.source.url ? (
                              <a
                                href={q.source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold underline-offset-2 hover:underline"
                                style={{
                                  borderColor: "var(--app-border)",
                                  color: "var(--app-accent)",
                                }}
                              >
                                <span>{q.source.label}</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : (
                              <span
                                className="rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                                style={{
                                  borderColor: "var(--app-border)",
                                  color: "var(--app-muted)",
                                }}
                              >
                                {q.source.label}
                              </span>
                            )
                          )}
                        </div>
                        <p className="whitespace-pre-line font-semibold">
                          {q.question}
                        </p>
                        {q.questionUrdu && (
                          <p
                            dir="rtl"
                            className="urdu-text text-right text-sm"
                            style={{ color: "var(--app-muted)" }}
                          >
                            {q.questionUrdu}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenAnswers((prev) => ({
                            ...prev,
                            [idx]: !prev[idx],
                          }))
                        }
                        aria-expanded={isOpen}
                        className="shrink-0 rounded-lg border p-2"
                        style={{ borderColor: "var(--app-border)" }}
                      >
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {isOpen && (
                      <div
                        className="mt-3 rounded-lg border-l-4 p-3 text-sm"
                        style={{
                          backgroundColor: "var(--app-card)",
                          borderColor: "var(--app-accent-secondary)",
                        }}
                      >
                        <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Model Solution & Explanation
                        </p>
                        <p className="whitespace-pre-line">{q.answer}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {activeLesson.citations.length > 0 && (
              <div
                className="mt-4 border-t pt-3"
                style={{ borderColor: "var(--app-border)" }}
              >
                <p
                  className="mb-2 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--app-muted)" }}
                >
                  Grounded Reference Sources
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeLesson.citations.map((cite) => (
                    <a
                      key={cite.uri}
                      href={cite.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs underline-offset-2 hover:underline"
                      style={{
                        borderColor: "var(--app-border)",
                        color: "var(--app-accent)",
                      }}
                    >
                      <span className="max-w-[200px] truncate">{cite.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>

          {activeLesson.externalResources && (
            <section
              className={cardClass}
              style={{
                backgroundColor: "var(--app-card)",
                borderColor: "var(--app-border)",
              }}
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-base font-bold sm:text-lg">
                  <Globe
                    className="h-5 w-5"
                    style={{ color: "var(--app-accent)" }}
                  />
                  <span>Verified Study Resources, Reddit &amp; YouTube</span>
                </h4>
                <span
                  className="text-xs"
                  style={{ color: "var(--app-muted)" }}
                >
                  Grounded links &amp; topic searches
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-400">
                    <Video className="h-3.5 w-3.5" />
                    <span>Recommended YouTube Videos</span>
                  </p>
                  {activeLesson.externalResources.youtube_videos.map(
                    (vid, idx) => (
                      <a
                        key={`${vid.url}-${idx}`}
                        href={vid.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl border p-3 transition hover:opacity-90"
                        style={{
                          backgroundColor: "var(--app-card-elevated)",
                          borderColor: "var(--app-border)",
                        }}
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: "var(--app-card)",
                              color: "var(--app-accent)",
                            }}
                          >
                            {vid.channel_or_source}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              vid.isFallbackSearch
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {vid.isFallbackSearch
                              ? "Direct Topic Search"
                              : "Verified Web Link"}
                          </span>
                        </div>
                        <p className="flex items-start justify-between gap-1 text-sm font-bold">
                          <span>{vid.title}</span>
                          <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        </p>
                        <p
                          className="mt-1 truncate text-[11px] font-medium underline underline-offset-2"
                          style={{ color: "var(--app-accent-secondary)" }}
                        >
                          {vid.url}
                        </p>
                        <p
                          className="mt-1 text-xs"
                          style={{ color: "var(--app-muted)" }}
                        >
                          {vid.timestamp_or_focus_guide[0] ||
                            `Video walkthrough & exam revision for ${activeLesson.topicTitle}.`}
                        </p>
                        {vid.timestamp_or_focus_guide.length > 1 && (
                          <ul
                            className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px]"
                            style={{ color: "var(--app-muted)" }}
                          >
                            {vid.timestamp_or_focus_guide.slice(1).map((g, gIdx) => (
                              <li key={gIdx}>{g}</li>
                            ))}
                          </ul>
                        )}
                      </a>
                    )
                  )}
                </div>

                <div className="space-y-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Reddit and Community Discussions</span>
                  </p>
                  {activeLesson.externalResources.community_discussions.map(
                    (disc, idx) => (
                      <a
                        key={`${disc.url}-${idx}`}
                        href={disc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl border p-3 transition hover:opacity-90"
                        style={{
                          backgroundColor: "var(--app-card-elevated)",
                          borderColor: "var(--app-border)",
                        }}
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: "var(--app-card)",
                              color: "var(--app-accent-secondary)",
                            }}
                          >
                            {disc.platform}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              disc.isFallbackSearch
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {disc.isFallbackSearch
                              ? "Direct Topic Search"
                              : "Verified Web Link"}
                          </span>
                        </div>
                        <p className="flex items-start justify-between gap-1 text-sm font-bold">
                          <span>{disc.title}</span>
                          <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        </p>
                        <p
                          className="mt-1 truncate text-[11px] font-medium underline underline-offset-2"
                          style={{ color: "var(--app-accent-secondary)" }}
                        >
                          {disc.url}
                        </p>
                        <p
                          className="mt-1 text-xs"
                          style={{ color: "var(--app-muted)" }}
                        >
                          {disc.summary}
                        </p>
                      </a>
                    )
                  )}
                </div>

                <div className="space-y-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                    <Globe className="h-3.5 w-3.5" />
                    <span>Important Websites and Topic Links</span>
                  </p>
                  {activeLesson.externalResources.study_websites.map(
                    (site, idx) => (
                      <a
                        key={`${site.url}-${idx}`}
                        href={site.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl border p-3 transition hover:opacity-90"
                        style={{
                          backgroundColor: "var(--app-card-elevated)",
                          borderColor: "var(--app-border)",
                        }}
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: "var(--app-card)",
                              color: "var(--app-accent)",
                            }}
                          >
                            {site.domain}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              site.isFallbackSearch
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {site.isFallbackSearch
                              ? "Direct Topic Search"
                              : "Verified Web Link"}
                          </span>
                        </div>
                        <p className="flex items-start justify-between gap-1 text-sm font-bold">
                          <span>{site.title}</span>
                          <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        </p>
                        <p
                          className="mt-1 truncate text-[11px] font-medium underline underline-offset-2"
                          style={{ color: "var(--app-accent-secondary)" }}
                        >
                          {site.url}
                        </p>
                        <p
                          className="mt-1 text-xs"
                          style={{ color: "var(--app-muted)" }}
                        >
                          {site.why_useful}
                        </p>
                      </a>
                    )
                  )}
                </div>
              </div>
            </section>
          )}

          <AskTeacherPanel
            subject={activeLesson.subject}
            topicTitle={activeLesson.topicTitle}
            topicContext={`${activeLesson.explanationEnglish}\nKey Terms: ${activeLesson.keyTerms.join(", ")}${
              activeLesson.deepChapter
                ? `\nChapter Overview: ${activeLesson.deepChapter.chapter_overview_english}`
                : ""
            }`}
          />
        </div>
      )}
    </div>
  );
}
