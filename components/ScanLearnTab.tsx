"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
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
  UploadCloud,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { formatStudyLevelLabel } from "@/components/AccessibilityBar";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { AskTeacherPanel } from "@/components/AskTeacherPanel";
import { TtsSpeakingWave } from "@/components/AudioVisualizer";
import { FocusGuardBanner } from "@/components/FocusGuardBanner";
import { useStudyFocusGuard } from "@/hooks/useStudyFocusGuard";
import { audioController } from "@/lib/audioController";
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
  BoardQuestion,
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
            color: "#101010",
          }}
        >
          {part}
        </mark>
      );
    }
    return <React.Fragment key={`${part}-${idx}`}>{part}</React.Fragment>;
  });
}

function encodeCanvasJpegUnderLimit(
  source: HTMLImageElement | HTMLVideoElement,
  rawW: number,
  rawH: number,
  maxBytes = 900_000
): string {
  const dimSteps = [768, 640, 512];
  const qualitySteps = [0.65, 0.5, 0.38];

  let lastDataUrl = "";
  for (const maxDim of dimSteps) {
    const scale = Math.min(1, maxDim / Math.max(1, rawW, rawH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rawW * scale));
    canvas.height = Math.max(1, Math.round(rawH * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return lastDataUrl;
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    for (const q of qualitySteps) {
      lastDataUrl = canvas.toDataURL("image/jpeg", q);
      const base64Part = lastDataUrl.split(",")[1] || lastDataUrl;
      const approxBytes = Math.round((base64Part.length * 3) / 4);
      if (approxBytes <= maxBytes) {
        return lastDataUrl;
      }
    }
  }
  return lastDataUrl;
}

function compressImageDataUrl(rawDataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const encoded = encodeCanvasJpegUnderLimit(
        img,
        img.width || 768,
        img.height || 768
      );
      resolve(encoded || rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function extractQuestionOptions(q: BoardQuestion): {
  promptText: string;
  options: string[];
} {
  if (Array.isArray(q.options) && q.options.length >= 2) {
    return {
      promptText: q.question,
      options: q.options.map((opt) => opt.trim()).filter(Boolean),
    };
  }
  const normalized = (q.question || "").replace(/\r\n/g, "\n");
  const optionRegex = /(?:^|\n|\s)(?:\(?([A-Da-d])\)|\b([A-Da-d])\.)\s+([^\n]+)/g;
  const matches = Array.from(normalized.matchAll(optionRegex));
  if (matches.length >= 2) {
    const firstIndex = matches[0].index ?? normalized.length;
    const promptText = normalized.slice(0, firstIndex).trim() || normalized;
    const options = matches.map((m) => m[3].trim()).filter(Boolean);
    if (options.length >= 2) {
      return { promptText, options };
    }
  }
  return { promptText: q.question, options: [] };
}

function isOptionCorrect(
  optionText: string,
  optionIdx: number,
  answerText: string
): boolean {
  const cleanAnswer = (answerText || "").trim().toLowerCase();
  const cleanOpt = optionText.trim().toLowerCase();
  if (!cleanAnswer || !cleanOpt) {
    return false;
  }
  const letter = String.fromCharCode(97 + optionIdx);
  const letterPrefixRegex = new RegExp(
    `^(?:option\\s+)?\\(?${letter}\\)?(?:[).:\\s-]|$)`,
    "i"
  );
  if (letterPrefixRegex.test(cleanAnswer)) {
    return true;
  }
  if (cleanAnswer === cleanOpt || cleanAnswer.includes(cleanOpt)) {
    return true;
  }
  return false;
}

interface VerifiedResourceItem {
  title: string;
  url: string;
  domain: string;
  badge: "YouTube" | "Article" | "Docs";
  description: string;
}

function parseValidResourceUrl(rawUrl?: string): {
  url: string;
  domain: string;
} | null {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const domain = parsed.hostname.replace(/^www\./i, "");
    if (!domain || !domain.includes(".")) {
      return null;
    }
    return { url: parsed.toString(), domain };
  } catch {
    return null;
  }
}

function buildVerifiedResourcesList(
  resources: ScanLessonResult["externalResources"]
): VerifiedResourceItem[] {
  if (!resources) {
    return [];
  }
  const items: VerifiedResourceItem[] = [];
  const seen = new Set<string>();

  for (const vid of resources.youtube_videos || []) {
    const parsed = parseValidResourceUrl(vid.url);
    if (!parsed || seen.has(parsed.url)) {
      continue;
    }
    seen.add(parsed.url);
    items.push({
      title: vid.title?.trim() || "YouTube Video Lesson",
      url: parsed.url,
      domain: vid.channel_or_source?.trim() || parsed.domain,
      badge: "YouTube",
      description: vid.timestamp_or_focus_guide?.[0]?.trim() || "",
    });
  }

  for (const disc of resources.community_discussions || []) {
    const parsed = parseValidResourceUrl(disc.url);
    if (!parsed || seen.has(parsed.url)) {
      continue;
    }
    seen.add(parsed.url);
    items.push({
      title: disc.title?.trim() || "Student Discussion",
      url: parsed.url,
      domain: parsed.domain,
      badge: "Article",
      description: disc.summary?.trim() || "",
    });
  }

  for (const site of resources.study_websites || []) {
    const parsed = parseValidResourceUrl(site.url);
    if (!parsed || seen.has(parsed.url)) {
      continue;
    }
    seen.add(parsed.url);
    const isDocs =
      /docs|wiki|khan|ncert|openstax|libretexts|geeksforgeeks|mdn/i.test(
        `${parsed.domain} ${site.title || ""}`
      );
    items.push({
      title: site.title?.trim() || "Study Reference",
      url: parsed.url,
      domain: site.domain?.trim() || parsed.domain,
      badge: isDocs ? "Docs" : "Article",
      description: site.why_useful?.trim() || "",
    });
  }

  return items;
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
  const unifiedFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isDragOver, setIsDragOver] = useState(false);

  const [selectedFile, setSelectedFile] = useState<SelectedFileMeta | null>(
    null
  );
  const [parsingStatus, setParsingStatus] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [scanError, setScanError] = useState<string | null>(null);
  const [urduScriptMode, setUrduScriptMode] = useState<"urdu" | "roman">("urdu");
  const [openAnswers, setOpenAnswers] = useState<Record<number, boolean>>({
    0: true,
  });
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false);

  const [problemStatement, setProblemStatement] = useState("");
  const [solutionText, setSolutionText] = useState("");
  const [typedTopic, setTypedTopic] = useState("");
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

  const focusGuard = useStudyFocusGuard({
    isActive: Boolean(activeLesson || activeCheckResult),
    isBusy: isScanning || Boolean(parsingStatus),
    isTeacherSpeaking: isSpeaking,
    turnKey: activeLesson
      ? activeLesson.topicTitle
      : activeCheckResult
        ? activeCheckResult.topic_title
        : "idle",
    speakAlert: (alertText, emotion) => speakText(alertText, "ur", { emotion }),
    prefetchAlert: (alertText, emotion) =>
      prefetchText(alertText, "ur", { emotion }),
    onBeforeAlertSpeak: () => {
      audioController.stop();
    },
  });

  useEffect(() => {
    if (!isScanning && !parsingStatus) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isScanning, parsingStatus]);

  const stopCameraStream = useCallback(() => {
    audioController.stop();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsLiveCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      audioController.stop();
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

      audioController.stop();
      setScanError(null);
      setIsScanning(true);
      announce("Analyzing study material and preparing personalized Urdu summary.");

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 45000);

      try {
        const res = await fetch("/api/scan-lesson", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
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
        const isAbort =
          err instanceof Error && err.name === "AbortError";
        const msg = isAbort
          ? "Analysis took too long and timed out. Please try again with a clearer or smaller image."
          : err instanceof Error
            ? err.message
            : "Failed to scan lesson.";
        setScanError(msg);
        announce(`Error: ${msg}`);
      } finally {
        window.clearTimeout(timeoutId);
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

      audioController.stop();
      setScanError(null);
      setIsScanning(true);
      setRevealedSteps({});
      announce("Checking your solution step by step for mistakes.");

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 45000);

      try {
        const res = await fetch("/api/check-work", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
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
        const isAbort =
          err instanceof Error && err.name === "AbortError";
        const msg = isAbort
          ? "Work check timed out. Please try again with a clearer or smaller image."
          : err instanceof Error
            ? err.message
            : "Failed to check work.";
        setScanError(msg);
        announce(`Error: ${msg}`);
      } finally {
        window.clearTimeout(timeoutId);
        setIsScanning(false);
        setParsingStatus(null);
      }
    },
    [announce, isVoice, onCheckWorkReady, prefetchText, speakText, student]
  );

  const processImageFile = async (file: File) => {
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

  const processDocumentFile = async (file: File) => {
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

  const handleAnyFileSelected = async (file: File) => {
    const isImage =
      file.type.startsWith("image/") ||
      /\.(jpe?g|png|webp)$/i.test(file.name);
    if (isImage) {
      await processImageFile(file);
    } else {
      await processDocumentFile(file);
    }
  };

  const handleImageFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await processImageFile(file);
  };

  const handleUnifiedFileInputChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await handleAnyFileSelected(file);
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    if (isBusy) return;
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await handleAnyFileSelected(file);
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
        sampleTopic: preset.sampleTopic,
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

  const handleTypedTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = typedTopic.trim();
    if (!cleaned) {
      setScanError("Please type a topic or question you want to understand.");
      return;
    }
    setSelectedFile(null);
    void runScan({ sampleTopic: cleaned });
  };

  const openLiveCamera = async () => {
    audioController.stop();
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
    const dataUrl = encodeCanvasJpegUnderLimit(video, rawW, rawH);
    if (!dataUrl) {
      return;
    }
    stopCameraStream();
    const base64Part = dataUrl.split(",")[1] || dataUrl;
    setSelectedFile({
      badge: "IMAGE",
      name: "Captured Photo.jpg",
      sizeLabel: formatFileSize(Math.round((base64Part.length * 3) / 4)),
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
      audioController.stop();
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
        if (isSpeaking) {
          audioController.stop();
          stopSpeaking();
          return;
        }
        if (hasAudioContent) {
          handleToggleAudio();
          return;
        }
        if (isVoice) {
          void speakText(
            "سبق سننے کے لیے کوئی تصویر اپ لوڈ کریں یا ٹاپک لکھیں۔",
            "ur"
          );
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    activeCheckResult,
    activeLesson,
    handleToggleAudio,
    isSpeaking,
    isVoice,
    scanMode,
    speakText,
    stopSpeaking,
  ]);

  const cardClass = "rounded-[25px] border-2 p-5 sm:p-7";

  const verdictBadgeMeta = (verdict: CheckWorkResult["verdict"]) => {
    if (verdict === "correct") {
      return {
        label: "All Correct",
        bg: "#10B981",
        text: "#101010",
      };
    }
    if (verdict === "partially_correct") {
      return {
        label: "Almost There",
        bg: "#F59E0B",
        text: "#101010",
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
    <div className="space-y-6">
      <FocusGuardBanner
        alert={focusGuard.activeAlert}
        onDismiss={focusGuard.dismissAlert}
      />
      <div className="no-scrollbar flex items-center justify-between gap-2 overflow-x-auto pb-1 sm:pb-0">
        <div
          role="tablist"
          aria-label="Study Mode Toggle"
          className="inline-flex shrink-0 items-center gap-1 rounded-[25px] border-2 p-1"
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
              audioController.stop();
              setScanError(null);
              onScanModeChange("explain");
              announce("Explain This Topic mode selected.");
            }}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[20px] px-4 text-sm font-medium transition"
            style={{
              backgroundColor:
                scanMode === "explain" ? "var(--app-accent)" : "transparent",
              color: scanMode === "explain" ? "#101010" : "var(--app-text)",
            }}
          >
            <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span>Explain Topic</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={scanMode === "check"}
            onClick={() => {
              audioController.stop();
              setScanError(null);
              onScanModeChange("check");
              announce("Check My Work mistake detector mode selected.");
            }}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[20px] px-4 text-sm font-medium transition"
            style={{
              backgroundColor:
                scanMode === "check"
                  ? "var(--app-accent-secondary)"
                  : "transparent",
              color: scanMode === "check" ? "#101010" : "var(--app-text)",
            }}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span>Check My Work</span>
          </button>
        </div>

        {isVoice && (
          <span
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[25px] px-4 text-sm font-medium"
            style={{
              backgroundColor: "var(--app-accent)",
              color: "#101010",
            }}
          >
            <Volume2 className="h-4 w-4" strokeWidth={2} />
            <span>Space: Play/Pause Urdu</span>
          </span>
        )}
      </div>

      <section
        className={cardClass}
        style={{
          backgroundColor: "var(--app-card)",
          borderColor: "var(--app-border)",
        }}
      >
        <div className="mb-5">
          <h2
            className="font-['Poppins'] text-lg font-bold sm:text-xl"
            style={{ color: "var(--app-text)" }}
          >
            {scanMode === "check"
              ? "Check My Work"
              : "Scan Notes or Documents"}
          </h2>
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
          ref={unifiedFileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.pdf,.docx,.doc,.pptx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown"
          onChange={handleUnifiedFileInputChange}
          className="hidden"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isBusy) setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => void handleDrop(e)}
          className="flex flex-col items-center justify-center rounded-[22px] border-2 border-dashed p-6 text-center transition-colors sm:p-8"
          style={{
            backgroundColor: "var(--app-card-elevated)",
            borderColor: isDragOver ? "var(--app-accent)" : "var(--app-border)",
          }}
        >
          <div
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-[14px] border-2 text-[#FFAE00]"
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <UploadCloud className="h-6 w-6" strokeWidth={2} />
          </div>

          <h3
            className="font-['Poppins'] text-base font-bold sm:text-lg"
            style={{ color: "var(--app-text)" }}
          >
            {scanMode === "check"
              ? "Drop solved notebook photo or document here"
              : "Drop notes, photo, or document here"}
          </h3>

          <span
            className="mt-2 inline-block rounded-full border px-3 py-1 text-xs font-medium"
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
              color: "var(--app-muted)",
            }}
          >
            JPG, PNG, PDF, DOCX, PPTX · Max 3 MB
          </span>

          <div className="mt-5 grid w-full max-w-sm grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void openLiveCamera()}
              className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 py-2.5 text-sm font-bold text-[#101010] transition-colors hover:bg-[#FF8000] disabled:opacity-60 sm:px-6 sm:py-3 sm:text-base"
            >
              <Camera className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Take Photo</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => unifiedFileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 py-2.5 text-sm font-semibold transition-colors hover:border-[#FFAE00] disabled:opacity-60 sm:px-6 sm:py-3 sm:text-base"
              style={{
                backgroundColor: "var(--app-card)",
                borderColor: "var(--app-border)",
                color: "var(--app-text)",
              }}
            >
              <Upload className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Upload File</span>
            </button>
          </div>
        </div>

        {scanMode === "explain" ? (
          <div className="mt-4 space-y-4">
            <form
              onSubmit={handleTypedTopicSubmit}
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <input
                id="quick-topic-input"
                type="text"
                value={typedTopic}
                onChange={(e) => setTypedTopic(e.target.value)}
                disabled={isBusy}
                placeholder="Or type any topic to learn, e.g., Binary Search Trees or Ohm's Law..."
                aria-label="Or type any topic to learn"
                className="w-full rounded-[25px] border-2 px-4 py-2.5 text-sm outline-none transition-colors focus:border-[#FFAE00] sm:text-base"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              />
              <button
                type="submit"
                disabled={isBusy || !typedTopic.trim()}
                className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-5 py-2.5 text-sm font-bold text-[#101010] transition-colors hover:bg-[#FF8000] disabled:opacity-50 sm:px-6 sm:py-3 sm:text-base"
              >
                {isScanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : (
                  <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} />
                )}
                <span>Explain</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-medium" style={{ color: "var(--app-muted)" }}>
                Try a sample:
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSamplePreset("cs")}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-[#FFAE00] disabled:opacity-50"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <Cpu className="h-3.5 w-3.5 text-[#FFAE00]" strokeWidth={2} />
                <span>CS: Binary Search Trees</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSamplePreset("physics")}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-[#FFAE00] disabled:opacity-50"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <Magnet className="h-3.5 w-3.5 text-[#FFAE00]" strokeWidth={2} />
                <span>Physics: Electromagnetic Induction</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium" style={{ color: "var(--app-muted)" }}>
                Try a sample:
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSampleMistakePreset("math_mistake")}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-[#FFAE00] disabled:opacity-50"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <Sigma className="h-3.5 w-3.5 text-[#FFAE00]" strokeWidth={2} />
                <span>{SAMPLE_MISTAKE_PRESETS.math_mistake.label}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSampleMistakePreset("code_mistake")}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-[#FFAE00] disabled:opacity-50"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <Code2 className="h-3.5 w-3.5 text-[#FFAE00]" strokeWidth={2} />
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
                  className={`w-full rounded-[25px] border-2 border-[#363636] px-3.5 py-2.5 text-sm outline-none ${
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
                  className={`w-full rounded-[25px] border-2 border-[#363636] px-3.5 py-3 font-mono text-xs outline-none sm:text-sm ${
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
                className={`flex w-full items-center justify-center gap-2 rounded-[25px] px-5 py-3.5 font-bold transition disabled:opacity-50 ${
                  isLowVision || isVoice
                    ? "min-h-[60px] text-lg"
                    : "text-sm sm:text-base"
                }`}
                style={{
                  backgroundColor: "var(--app-accent-secondary)",
                  color: "#101010",
                }}
              >
                {isScanning ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin"  strokeWidth={2}/>
                    <span>Checking Step-by-Step...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-5 w-5"  strokeWidth={2}/>
                    <span>Check My Work for Mistakes</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {isLiveCameraOpen && (
          <div className="mt-4 overflow-hidden rounded-[25px] border-2 border-[#363636] border-amber-500/60 bg-black p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-400">
                Align page or diagram inside frame
              </span>
              <button
                type="button"
                onClick={stopCameraStream}
                aria-label="Close Camera"
                className="rounded-[25px] p-1 text-zinc-300 hover:bg-zinc-800"
              >
                <X className="h-5 w-5"  strokeWidth={2}/>
              </button>
            </div>
            <video
              ref={videoRef}
              playsInline
              muted
              className="max-h-72 w-full rounded-[25px] object-cover"
            />
            <button
              type="button"
              onClick={() => void captureFromLiveCamera()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-[25px] bg-amber-500 py-3 font-bold text-zinc-950"
            >
              <Camera className="h-5 w-5"  strokeWidth={2}/>
              <span>
                {scanMode === "check" ? "Snap & Check Work" : "Snap & Analyze"}
              </span>
            </button>
          </div>
        )}

        {parsingStatus && (
          <div
            className="mt-4 flex items-center gap-3 rounded-[25px] border-2 border-[#363636] p-4"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-accent)",
            }}
          >
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: "var(--app-accent)" }}
             strokeWidth={2}/>
            <p className="text-sm font-semibold">{parsingStatus}</p>
          </div>
        )}

        {selectedFile && (
          <div
            className="mt-4 overflow-hidden rounded-[25px] border-2 border-[#363636]"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-accent)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="shrink-0 rounded-[25px] px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: "var(--app-accent)",
                    color: "#101010",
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
                    <Loader2 className="h-3.5 w-3.5 animate-spin"  strokeWidth={2}/>
                    <span>
                      {scanMode === "check" ? "Checking..." : "Analyzing..."}
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearSelectedFile}
                  aria-label="Remove selected file"
                  className="rounded-[25px] border-2 border-[#363636] p-1.5 transition"
                  style={{
                    backgroundColor: "var(--app-card)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <X className="h-4 w-4"  strokeWidth={2}/>
                </button>
              </div>
            </div>

            {selectedFile.imageUrl && (
              <img
                src={selectedFile.imageUrl}
                alt="Selected study image preview"
                className="max-h-60 w-full border-t-2 border-[#363636] bg-zinc-950/60 object-contain"
                style={{ borderColor: "var(--app-border)" }}
              />
            )}
          </div>
        )}

        {isScanning && (
          <div
            className="mt-4 flex flex-col gap-2 rounded-[25px] border-2 border-[#363636] p-4 sm:flex-row sm:items-center sm:justify-between"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-accent)",
            }}
          >
            <div className="flex items-start gap-3">
              <Loader2
                className="mt-0.5 h-5 w-5 shrink-0 animate-spin"
                style={{ color: "var(--app-accent)" }}
                strokeWidth={2}
              />
              <p className="text-sm font-medium" style={{ color: "var(--app-text)" }}>
                {scanMode === "check"
                  ? "Inspecting your work step-by-step and pinpointing errors... This usually takes 15–30 seconds."
                  : "Analyzing your notes & generating Urdu/English explanation... This usually takes 15–30 seconds (up to 1 minute for large files)."}
              </p>
            </div>
            <span
              className="w-fit shrink-0 whitespace-nowrap rounded-full border border-[#363636] px-3 py-1 text-xs font-semibold tabular-nums"
              style={{
                backgroundColor: "var(--app-card)",
                color: "var(--app-accent)",
              }}
            >
              {elapsedSeconds}s elapsed
            </span>
          </div>
        )}

        {scanError && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[25px] border-2 border-red-500/60 bg-red-500/10 px-4 py-3 text-sm text-red-400"
          >
            <span>{scanError}</span>
            {(selectedFile?.imageUrl || typedTopic.trim()) && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  if (selectedFile?.imageUrl) {
                    if (scanMode === "check") {
                      void runCheckWork({
                        fileBase64: selectedFile.imageUrl,
                        mimeType: "image/jpeg",
                        problemStatement: problemStatement.trim() || undefined,
                        solutionText: solutionText.trim() || undefined,
                      });
                    } else {
                      void runScan({
                        imageBase64: selectedFile.imageUrl,
                        mimeType: "image/jpeg",
                      });
                    }
                  } else if (typedTopic.trim()) {
                    void runScan({ sampleTopic: typedTopic.trim() });
                  }
                }}
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[20px] bg-[#FFAE00] px-3.5 text-xs font-bold text-[#101010] transition hover:bg-[#FF8000] disabled:opacity-50"
              >
                Try Again
              </button>
            )}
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
                    className="rounded-[25px] px-3 py-1 text-xs font-bold uppercase tracking-wider"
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
                    className="rounded-[25px] px-3 py-1 text-xs font-bold"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      color: "var(--app-accent)",
                    }}
                  >
                    {activeCheckResult.accuracy_score}% Accuracy
                  </span>
                  <span
                    className="rounded-[25px] border-2 border-[#363636] px-2.5 py-0.5 text-xs font-medium"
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
                  className={`relative z-20 inline-flex items-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 py-2.5 text-sm font-bold text-[#101010] transition hover:bg-[#FF8000] ${
                    isLowVision || isVoice ? "min-h-[54px] text-base" : ""
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <Pause className="h-4 w-4 fill-current"  strokeWidth={2}/>
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current"  strokeWidth={2}/>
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
                  className={`inline-flex items-center gap-1.5 rounded-[25px] border-2 border-[#363636] px-3 py-2.5 text-xs font-semibold sm:text-sm ${
                    isLowVision ? "min-h-[54px] border-2" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <Languages className="h-4 w-4"  strokeWidth={2}/>
                  <span>
                    {urduScriptMode === "urdu" ? "Roman Urdu" : "اردو رسم الخط"}
                  </span>
                </button>

                <div
                  className="inline-flex items-center gap-1 rounded-[25px] border-2 border-[#363636] p-1"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  <Gauge
                    className="ml-1.5 h-3.5 w-3.5"
                    style={{ color: "var(--app-muted)" }}
                   strokeWidth={2}/>
                  {SPEED_OPTIONS.map((spd) => {
                    const active = ttsSpeed === spd;
                    return (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setTtsSpeed(spd)}
                        aria-pressed={active}
                        className="rounded-[25px] px-2 py-1 text-xs font-bold transition"
                        style={{
                          backgroundColor: active
                            ? "var(--app-accent)"
                            : "transparent",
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
                    exportCheckWorkReportPdf(activeCheckResult, student)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-[25px] border-2 border-[#363636] px-3 py-2.5 text-xs font-bold sm:text-sm ${
                    isLowVision ? "min-h-[54px] border-2" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-accent)",
                    color: "var(--app-accent)",
                  }}
                >
                  <Download className="h-4 w-4"  strokeWidth={2}/>
                  <span>Download PDF</span>
                </button>
              </div>
            </div>

            {activeCheckResult.dbUpdated && (
              <div
                aria-live="polite"
                className="mt-4 rounded-[25px] border-2 border-emerald-500/70 bg-emerald-500/10 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 sm:text-sm">
                    <Database className="h-4 w-4"  strokeWidth={2}/>
                    Mastery Tracker Updated Automatically
                  </span>
                  <span className="rounded-[25px] bg-emerald-500 px-2.5 py-0.5 text-xs font-bold text-zinc-950">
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
                        className="rounded-[25px] border-2 border-[#363636] border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-200"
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
                  className={`urdu-text rounded-[25px] border-2 border-[#363636] p-4 text-right ${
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
                  className={`rounded-[25px] border-2 border-[#363636] p-4 ${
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
                className="rounded-[25px] border-2 border-[#363636] p-4"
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
              className={`mt-5 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[25px] px-4 py-3 text-sm font-bold transition hover:opacity-95 sm:px-6 sm:py-3.5 sm:text-base ${
                isLowVision || isVoice ? "min-h-[64px] text-lg" : ""
              }`}
              style={{
                backgroundColor: "var(--app-accent)",
                color: "#101010",
              }}
            >
              <Mic className="h-5 w-5 shrink-0" strokeWidth={2} />
              <span>Ready for Viva (Practice This Mistake)</span>
              <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
            </button>
          </section>

          {activeCheckResult.what_you_did_right.length > 0 && (
            <section className="rounded-[25px] border-2 border-emerald-500/60 bg-emerald-500/10 p-4 sm:p-5">
              <h4 className="mb-2.5 flex items-center gap-2 text-base font-bold text-emerald-300 sm:text-lg">
                <CheckCircle2 className="h-5 w-5"  strokeWidth={2}/>
                <span>What You Did Right</span>
              </h4>
              <ul className="space-y-2">
                {activeCheckResult.what_you_did_right.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-sm sm:text-base"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"  strokeWidth={2}/>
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
                <AlertCircle className="h-5 w-5 text-amber-400"  strokeWidth={2}/>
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
                className="inline-flex items-center gap-1.5 rounded-[25px] border-2 border-[#363636] px-3 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text)",
                }}
              >
                <Languages className="h-3.5 w-3.5"  strokeWidth={2}/>
                <span>
                  {mistakeLangView === "urdu" ? "Show English" : "اردو دیکھیں"}
                </span>
              </button>
            </div>

            {activeCheckResult.mistakes_found.length === 0 ? (
              <div
                className="rounded-[25px] border-2 border-[#363636] p-4 text-sm"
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
                      className="rounded-[25px] border-2 border-[#363636] p-4"
                      style={{
                        backgroundColor: "var(--app-card-elevated)",
                        borderColor: "var(--app-border)",
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="rounded-[25px] px-2.5 py-1 text-xs font-bold"
                          style={{
                            backgroundColor: "var(--app-accent)",
                            color: "#101010",
                          }}
                        >
                          {mistake.step_or_line}
                        </span>
                      </div>

                      <div className="mt-2.5 rounded-[25px] border-2 border-[#363636] border-red-500/40 bg-red-500/10 p-3">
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
                        className="mt-3 rounded-[25px] border-l-4 p-3"
                        style={{
                          backgroundColor: "var(--app-card)",
                          borderColor: "var(--app-accent)",
                        }}
                      >
                        <p
                          className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                          style={{ color: "var(--app-accent)" }}
                        >
                          <HelpCircle className="h-3.5 w-3.5"  strokeWidth={2}/>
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
                          className={`inline-flex items-center gap-2 rounded-[25px] border px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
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
                              <ChevronUp className="h-4 w-4" strokeWidth={2} />
                              <span>Hide Corrected Step</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-4 w-4" strokeWidth={2} />
                              <span>Reveal Corrected Step</span>
                            </>
                          )}
                        </button>

                        {isRevealed && (
                          <div className="mt-2.5 rounded-[25px] border-2 border-[#363636] border-emerald-500/50 bg-emerald-500/10 p-3">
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
                className="mt-4 flex items-start gap-2.5 rounded-[25px] border-2 border-[#363636] p-3.5"
                style={{
                  backgroundColor: "var(--app-card-elevated)",
                  borderColor: "var(--app-accent)",
                }}
              >
                <Lightbulb
                  className="mt-0.5 h-5 w-5 shrink-0"
                  style={{ color: "var(--app-accent)" }}
                 strokeWidth={2}/>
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
        <div className="space-y-6">
          <section
            className={cardClass}
            style={{
              backgroundColor: "var(--app-card)",
              borderColor: "var(--app-border)",
            }}
          >
            <div
              className="flex flex-col gap-4 border-b pb-5 lg:flex-row lg:items-center lg:justify-between"
              style={{ borderColor: "var(--app-border)" }}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-[25px] px-3 py-1 text-xs font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--app-accent)",
                      color: "#101010",
                    }}
                  >
                    {activeLesson.subject}
                  </span>
                  {formatStudyLevelLabel(student?.grade) && (
                    <span
                      className="text-xs font-medium"
                      style={{ color: "var(--app-muted)" }}
                    >
                      {formatStudyLevelLabel(student?.grade)}
                    </span>
                  )}
                </div>
                <h3 className="mt-2 font-['Poppins'] text-xl font-bold sm:text-2xl">
                  {activeLesson.topicTitle}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className="relative z-20 inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-4 text-sm font-medium text-[#101010] transition hover:bg-[#FF8000]"
                >
                  {isSpeaking ? (
                    <>
                      <Pause className="h-4 w-4 fill-current" strokeWidth={2} />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" strokeWidth={2} />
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
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FF8000]"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <Languages className="h-4 w-4" strokeWidth={2} />
                  <span>
                    {urduScriptMode === "urdu" ? "Roman Urdu" : "Urdu"}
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
                          backgroundColor: active
                            ? "var(--app-accent)"
                            : "transparent",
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
                  onClick={() => exportLessonReportPdf(activeLesson, student)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FF8000]"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                    color: "var(--app-text)",
                  }}
                >
                  <Download className="h-4 w-4 text-[#FFAE00]" strokeWidth={2} />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: "var(--app-accent)" }}
                >
                  {urduScriptMode === "urdu"
                    ? "Urdu Explanation"
                    : "Roman Urdu Explanation"}
                </span>
                <TtsSpeakingWave isSpeaking={isSpeaking} mode={mode} />
              </div>

              {urduScriptMode === "urdu" ? (
                <div
                  dir="rtl"
                  className="divide-y rounded-[22px] border-2 p-5 sm:p-6"
                  style={{
                    backgroundColor: "var(--app-card-elevated)",
                    borderColor: "var(--app-border)",
                  }}
                >
                  {activeLesson.explanationUrduChunks.map((chunk, idx) => (
                    <p
                      key={idx}
                      className={`urdu-text py-3 text-right first:pt-0 last:pb-0 ${
                        isDyslexia
                          ? "text-lg leading-loose tracking-wide"
                          : isLowVision
                            ? "text-xl"
                            : "text-base sm:text-lg"
                      }`}
                      style={{ borderColor: "var(--app-border)" }}
                    >
                      {chunk}
                    </p>
                  ))}
                </div>
              ) : (
                <div
                  className={`rounded-[22px] border-2 p-5 sm:p-6 ${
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
              className="mt-5 rounded-[22px] border-2 p-5 sm:p-6"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                borderColor: "var(--app-border)",
              }}
            >
              <span
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: "var(--app-accent-secondary)" }}
              >
                Summary &amp; Key Concepts
              </span>
              <p
                className={`mt-2 leading-relaxed ${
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
                <div className="mt-4 flex flex-wrap gap-2">
                  {activeLesson.keyTerms.map((term) => (
                    <span
                      key={term}
                      className="rounded-full border px-3 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: "var(--app-card)",
                        borderColor: "var(--app-border)",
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
              className={`mt-6 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-6 py-3.5 text-sm font-bold text-[#101010] transition hover:bg-[#FF8000] sm:text-base ${
                isLowVision || isVoice ? "min-h-[60px] text-lg" : ""
              }`}
            >
              <Mic className="h-5 w-5 shrink-0" strokeWidth={2} />
              <span>Ready for Viva</span>
              <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
            </button>
          </section>

          <AskTeacherPanel
            subject={activeLesson.subject}
            topicTitle={activeLesson.topicTitle}
            topicContext={`Summary: ${activeLesson.explanationEnglish}\nUrdu Summary: ${activeLesson.explanationUrdu}\nKey Concepts: ${activeLesson.keyTerms.join(", ")}${
              activeLesson.deepChapter
                ? `\nChapter Overview: ${activeLesson.deepChapter.chapter_overview_english}`
                : ""
            }`}
          />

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
                    className="inline-flex items-center gap-1.5 rounded-[25px] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--app-accent)",
                      color: "#101010",
                    }}
                  >
                    <Layers className="h-3.5 w-3.5"  strokeWidth={2}/>
                    Deep Chapter Summary Mode
                  </span>
                  <h4 className="mt-1.5 text-base font-bold sm:text-xl">
                    Complete Chapter Roadmap &amp; Section Breakdown
                  </h4>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isSpeaking) {
                        audioController.stop();
                        stopSpeaking();
                      } else {
                        void speakText(
                          activeLesson.deepChapter?.audio_recap_urdu || "",
                          "ur",
                          { emotion: "calm" }
                        );
                      }
                    }}
                    className="relative z-20 inline-flex items-center gap-2 rounded-[25px] px-3.5 py-2 text-xs font-bold sm:text-sm"
                    style={{
                      backgroundColor: "var(--app-accent-secondary)",
                      color: "#101010",
                    }}
                  >
                    {isSpeaking ? (
                      <>
                        <Pause className="h-3.5 w-3.5 fill-current"  strokeWidth={2}/>
                        <span>Pause Recap</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current"  strokeWidth={2}/>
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
                    className="rounded-[25px] border-2 border-[#363636] px-3 py-2 text-xs font-semibold"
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
                className="mb-4 rounded-[25px] border-2 border-[#363636] p-4"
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
                  className="mt-2 border-t-2 border-[#363636] pt-2 text-sm"
                  style={{
                    borderColor: "var(--app-border)",
                    color: "var(--app-muted)",
                  }}
                >
                  {activeLesson.deepChapter.chapter_overview_english}
                </p>
              </div>

              {activeLesson.deepChapter.high_yield_takeaways.length > 0 && (
                <div className="mb-4 rounded-[25px] border-2 border-[#363636] border-emerald-500/40 bg-emerald-500/10 p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    High-Yield Exam Takeaways
                  </p>
                  <ul className="space-y-1.5 text-sm">
                    {activeLesson.deepChapter.high_yield_takeaways.map(
                      (point, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"  strokeWidth={2}/>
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
                      className="rounded-[25px] border-2 border-[#363636] p-4"
                      style={{
                        backgroundColor: "var(--app-card-elevated)",
                        borderColor: "var(--app-border)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span
                            className="inline-block rounded-[25px] border-2 border-[#363636] px-2 py-0.5 text-[11px] font-semibold"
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
                          className="shrink-0 rounded-[25px] border-2 border-[#363636] p-2"
                          style={{ borderColor: "var(--app-border)" }}
                        >
                          {isSecOpen ? (
                            <ChevronUp className="h-4 w-4"  strokeWidth={2}/>
                          ) : (
                            <ChevronDown className="h-4 w-4"  strokeWidth={2}/>
                          )}
                        </button>
                      </div>

                      {isSecOpen && (
                        <div className="mt-3 space-y-3 border-t-2 border-[#363636] pt-3" style={{ borderColor: "var(--app-border)" }}>
                          {sec.important_formula_or_rule && (
                            <div
                              className="rounded-[25px] border-l-4 p-2.5 text-xs font-semibold sm:text-sm"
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
                 strokeWidth={2}/>
                <span>Diagram & Concept Breakdown</span>
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {activeLesson.diagramBreakdown.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-[25px] border-2 border-[#363636] p-3.5"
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
                 strokeWidth={2}/>
                <span>Tailored Practice Questions & Exam Prep</span>
              </h4>
              <span
                className="text-xs font-medium"
                style={{ color: "var(--app-muted)" }}
              >
                {student?.board}
              </span>
            </div>

            <div className="space-y-4">
              {activeLesson.boardQuestions.map((q, idx) => {
                const isOpen = Boolean(openAnswers[idx]);
                const selectionKey = `${activeLesson.topicTitle}-${idx}`;
                const selectedIdx = selectedOptions[selectionKey];
                const hasSelection = typeof selectedIdx === "number";
                const { promptText, options } = extractQuestionOptions(q);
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
                    className="rounded-[25px] border-2 p-5"
                    style={{
                      backgroundColor: "var(--app-card-elevated)",
                      borderColor: "var(--app-border)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-7 items-center rounded-[14px] bg-[#FFAE00] px-2.5 text-xs font-bold text-[#101010]">
                          Q{idx + 1}
                        </span>
                        <span
                          className="inline-flex h-7 items-center rounded-[14px] border-2 px-2.5 text-xs font-semibold"
                          style={{
                            backgroundColor: "var(--app-card)",
                            borderColor: "var(--app-border)",
                            color: "var(--app-text)",
                          }}
                        >
                          {q.marks} {q.marks === 1 ? "Mark" : "Marks"} · {typeLabel}
                        </span>
                        {q.boardReference && (
                          <span
                            className="text-xs font-medium"
                            style={{ color: "var(--app-muted)" }}
                          >
                            {q.boardReference}
                          </span>
                        )}
                      </div>

                      {q.source &&
                        (q.source.url && parseValidResourceUrl(q.source.url) ? (
                          <a
                            href={q.source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-[18px] border-2 px-2.5 py-1 text-xs font-medium transition hover:border-[#FFAE00]"
                            style={{
                              borderColor: "var(--app-border)",
                              color: "var(--app-accent)",
                            }}
                          >
                            <span>{q.source.label}</span>
                            <ExternalLink className="h-3 w-3" strokeWidth={2} />
                          </a>
                        ) : (
                          <span
                            className="rounded-[18px] border-2 px-2.5 py-1 text-xs font-medium"
                            style={{
                              borderColor: "var(--app-border)",
                              color: "var(--app-muted)",
                            }}
                          >
                            {q.source.label}
                          </span>
                        ))}
                    </div>

                    <p
                      className="mt-3 whitespace-pre-line font-heading text-sm font-semibold sm:text-base"
                      style={{ color: "var(--app-text)" }}
                    >
                      {promptText}
                    </p>

                    {q.questionUrdu && (
                      <p
                        dir="rtl"
                        className="urdu-text mt-2 text-right text-sm sm:text-base"
                        style={{ color: "var(--app-muted)" }}
                      >
                        {q.questionUrdu}
                      </p>
                    )}

                    {options.length >= 2 && (
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        {options.map((optText, optIdx) => {
                          const isChosen = selectedIdx === optIdx;
                          const correctMatch = isOptionCorrect(
                            optText,
                            optIdx,
                            q.answer
                          );
                          const showFeedback = hasSelection && (isChosen || correctMatch);
                          const optionBorder = showFeedback
                            ? correctMatch
                              ? "#10B981"
                              : isChosen
                                ? "#EF4444"
                                : "var(--app-border)"
                            : "var(--app-border)";
                          const optionBg = showFeedback
                            ? correctMatch
                              ? "rgba(16, 185, 129, 0.14)"
                              : isChosen
                                ? "rgba(239, 68, 68, 0.14)"
                                : "var(--app-card)"
                            : "var(--app-card)";

                          return (
                            <button
                              key={`${idx}-opt-${optIdx}`}
                              type="button"
                              onClick={() => {
                                setSelectedOptions((prev) => ({
                                  ...prev,
                                  [selectionKey]: optIdx,
                                }));
                                setOpenAnswers((prev) => ({
                                  ...prev,
                                  [idx]: true,
                                }));
                              }}
                              className="flex items-center gap-2.5 rounded-[18px] border-2 px-3.5 py-2.5 text-left text-sm transition hover:border-[#FFAE00]"
                              style={{
                                backgroundColor: optionBg,
                                borderColor: optionBorder,
                                color: "var(--app-text)",
                              }}
                            >
                              <span
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                                style={{
                                  backgroundColor: showFeedback
                                    ? correctMatch
                                      ? "#10B981"
                                      : isChosen
                                        ? "#EF4444"
                                        : "var(--app-card-elevated)"
                                    : "var(--app-card-elevated)",
                                  color: showFeedback
                                    ? "#101010"
                                    : "var(--app-text)",
                                }}
                              >
                                {String.fromCharCode(65 + optIdx)}
                              </span>
                              <span className="flex-1">{optText}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenAnswers((prev) => ({
                            ...prev,
                            [idx]: !prev[idx],
                          }))
                        }
                        aria-expanded={isOpen}
                        className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[25px] border-2 px-4 text-sm font-medium transition hover:border-[#FFAE00]"
                        style={{
                          backgroundColor: "var(--app-card)",
                          borderColor: isOpen ? "#FFAE00" : "var(--app-border)",
                          color: isOpen ? "#FFAE00" : "var(--app-text)",
                        }}
                      >
                        {isOpen ? (
                          <>
                            <ChevronUp className="h-4 w-4" strokeWidth={2} />
                            <span>Hide Explanation</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-4 w-4" strokeWidth={2} />
                            <span>Show Explanation</span>
                          </>
                        )}
                      </button>

                      {hasSelection && options.length >= 2 && (
                        <span
                          className={`text-xs font-bold ${
                            isOptionCorrect(
                              options[selectedIdx] || "",
                              selectedIdx,
                              q.answer
                            )
                              ? "text-emerald-400"
                              : "text-red-400"
                          }`}
                        >
                          {isOptionCorrect(
                            options[selectedIdx] || "",
                            selectedIdx,
                            q.answer
                          )
                            ? "Correct option selected"
                            : "Incorrect — review solution below"}
                        </span>
                      )}
                    </div>

                    {isOpen && (
                      <div
                        className="mt-3 rounded-[20px] border-2 p-4 text-sm"
                        style={{
                          backgroundColor: "var(--app-card)",
                          borderColor: "var(--app-border)",
                        }}
                      >
                        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                          <span>Model Answer &amp; Explanation</span>
                        </p>
                        <p
                          className="whitespace-pre-line leading-relaxed"
                          style={{ color: "var(--app-text)" }}
                        >
                          {q.answer}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {activeLesson.citations.length > 0 && (
              <div
                className="mt-4 border-t-2 border-[#363636] pt-3"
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
                      className="inline-flex items-center gap-1 rounded-[25px] border-2 border-[#363636] px-2.5 py-1 text-xs underline-offset-2 hover:underline"
                      style={{
                        borderColor: "var(--app-border)",
                        color: "var(--app-accent)",
                      }}
                    >
                      <span className="max-w-[200px] truncate">{cite.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0"  strokeWidth={2}/>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>

          {(() => {
            const verifiedResources = buildVerifiedResourcesList(
              activeLesson.externalResources
            );
            if (verifiedResources.length === 0) {
              return null;
            }
            return (
              <section
                className={cardClass}
                style={{
                  backgroundColor: "var(--app-card)",
                  borderColor: "var(--app-border)",
                }}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 font-heading text-base font-bold sm:text-lg">
                    <Globe
                      className="h-5 w-5"
                      style={{ color: "var(--app-accent)" }}
                      strokeWidth={2}
                    />
                    <span>Verified Study Resources</span>
                  </h4>
                  <span
                    className="text-xs font-medium"
                    style={{ color: "var(--app-muted)" }}
                  >
                    {verifiedResources.length} verified{" "}
                    {verifiedResources.length === 1 ? "source" : "sources"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {verifiedResources.map((item, idx) => (
                    <a
                      key={`${item.url}-${idx}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col justify-between gap-3 rounded-[25px] border-2 p-5 transition hover:border-[#FF8000]"
                      style={{
                        backgroundColor: "var(--app-card-elevated)",
                        borderColor: "var(--app-border)",
                      }}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex h-6 items-center rounded-[12px] px-2.5 text-xs font-bold"
                            style={{
                              backgroundColor:
                                item.badge === "YouTube"
                                  ? "rgba(239, 68, 68, 0.16)"
                                  : item.badge === "Docs"
                                    ? "rgba(16, 185, 129, 0.16)"
                                    : "rgba(255, 174, 0, 0.16)",
                              color:
                                item.badge === "YouTube"
                                  ? "#F87171"
                                  : item.badge === "Docs"
                                    ? "#34D399"
                                    : "#FFAE00",
                            }}
                          >
                            {item.badge}
                          </span>
                          <ExternalLink
                            className="h-4 w-4 shrink-0"
                            style={{ color: "var(--app-muted)" }}
                            strokeWidth={2}
                          />
                        </div>

                        <p
                          className="line-clamp-2 font-heading text-sm font-bold sm:text-base"
                          style={{ color: "var(--app-text)" }}
                        >
                          {item.title}
                        </p>

                        {item.description && (
                          <p
                            className="line-clamp-2 text-xs leading-relaxed sm:text-sm"
                            style={{ color: "var(--app-muted)" }}
                          >
                            {item.description}
                          </p>
                        )}
                      </div>

                      <span
                        className="truncate text-xs font-medium"
                        style={{ color: "var(--app-accent)" }}
                      >
                        {item.domain}
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            );
          })()}
        </div>
      )}
    </div>
  );
}
