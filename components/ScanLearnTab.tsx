"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpenCheck,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  FileImage,
  FileText,
  Languages,
  Loader2,
  Magnet,
  Mic,
  Pause,
  Play,
  Sparkles,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { formatStudyLevelLabel } from "@/components/AccessibilityBar";
import { useAccessibility } from "@/components/AccessibilityProvider";
import {
  createSampleTextbookImage,
  SAMPLE_PRESETS,
  type SamplePresetKey,
} from "@/lib/samplePages";
import type { ScanLessonResult } from "@/types";

interface ScanLearnTabProps {
  activeLesson: ScanLessonResult | null;
  onLessonReady: (lesson: ScanLessonResult) => void;
  onStartViva: (lesson: ScanLessonResult) => void;
}

const MAX_PDF_BYTES = Math.floor(3.5 * 1024 * 1024);

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
      const maxDim = 1024;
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
      resolve(canvas.toDataURL("image/jpeg", 0.75));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export function ScanLearnTab({
  activeLesson,
  onLessonReady,
  onStartViva,
}: ScanLearnTabProps) {
  const { mode, student, isSpeaking, speakText, stopSpeaking, announce } =
    useAccessibility();

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{
    name: string;
    sizeLabel: string;
  } | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [urduScriptMode, setUrduScriptMode] = useState<"urdu" | "roman">("urdu");
  const [openAnswers, setOpenAnswers] = useState<Record<number, boolean>>({
    0: true,
  });
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false);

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

  const runScan = useCallback(
    async (payload: {
      imageBase64?: string;
      fileBase64?: string;
      mimeType?: string;
      sampleTopic?: string;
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
        announce(`Lesson ready: ${data.topicTitle} in ${data.subject}.`);

        if (isVoice && data.explanationUrdu) {
          void speakText(data.explanationUrdu, "ur");
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to scan lesson.";
        setScanError(msg);
        announce(`Error: ${msg}`);
      } finally {
        setIsScanning(false);
      }
    },
    [announce, isVoice, onLessonReady, speakText, student]
  );

  const handleFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");

    if (isPdf) {
      if (file.size > MAX_PDF_BYTES) {
        setPdfPreview(null);
        setPreviewUrl(null);
        const errMsg = `This PDF is ${formatBytes(file.size)}, which exceeds the 3.5 MB upload limit. Please upload a smaller PDF or a screenshot of the specific lecture slides/pages.`;
        setScanError(errMsg);
        announce(errMsg);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const pdfDataUrl = typeof reader.result === "string" ? reader.result : "";
        if (!pdfDataUrl) {
          return;
        }
        setPreviewUrl(null);
        setPdfPreview({
          name: file.name,
          sizeLabel: formatBytes(file.size),
        });
        void runScan({
          fileBase64: pdfDataUrl,
          mimeType: "application/pdf",
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];
    if (file.type && !allowedImageTypes.includes(file.type) && !file.type.startsWith("image/")) {
      setScanError(
        "Unsupported file format. Please upload a JPEG, PNG, WebP image or a PDF under 3.5 MB."
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const rawDataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawDataUrl) {
        return;
      }
      setPdfPreview(null);
      const compressedUrl = await compressImageDataUrl(rawDataUrl);
      setPreviewUrl(compressedUrl);
      void runScan({
        imageBase64: compressedUrl,
        mimeType: "image/jpeg",
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSamplePreset = (key: SamplePresetKey) => {
    const preset = SAMPLE_PRESETS[key];
    setPdfPreview(null);
    const generatedImage = createSampleTextbookImage(key);
    if (generatedImage) {
      setPreviewUrl(generatedImage);
      void runScan({
        imageBase64: generatedImage,
        mimeType: "image/jpeg",
      });
    } else {
      void runScan({ sampleTopic: preset.sampleTopic });
    }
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
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(rawW, rawH));

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rawW * scale));
    canvas.height = Math.max(1, Math.round(rawH * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
    stopCameraStream();
    setPdfPreview(null);
    setPreviewUrl(dataUrl);
    void runScan({ imageBase64: dataUrl, mimeType: "image/jpeg" });
  };

  const handleToggleAudio = useCallback(() => {
    if (!activeLesson) {
      return;
    }
    if (isSpeaking) {
      stopSpeaking();
    } else {
      void speakText(activeLesson.explanationUrdu, "ur");
    }
  }, [activeLesson, isSpeaking, speakText, stopSpeaking]);

  useEffect(() => {
    if (!isVoice || !activeLesson) {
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
  }, [activeLesson, handleToggleAudio, isVoice]);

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
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold sm:text-xl">
              Scan Notes, Textbook Pages, or PDF Slides
            </h2>
            <p className="text-sm" style={{ color: "var(--app-muted)" }}>
              Capture a page or upload lecture slides (PDF/image) for instant
              Urdu audio, diagram breakdown, and tailored practice questions for{" "}
              {formatStudyLevelLabel(student?.grade)}.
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
          onChange={handleFileSelected}
          className="hidden"
        />
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={handleFileSelected}
          className="hidden"
        />

        <div
          className={`grid gap-3 ${
            isVoice ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
          }`}
        >
          <button
            type="button"
            disabled={isScanning}
            onClick={() => void openLiveCamera()}
            className={`flex items-center justify-center gap-2.5 rounded-xl px-4 py-3.5 font-bold transition disabled:opacity-60 ${
              isLowVision || isVoice ? "min-h-[60px] text-lg" : "text-sm sm:text-base"
            }`}
            style={{
              backgroundColor: "var(--app-accent)",
              color: "#09090B",
            }}
          >
            <Camera className="h-5 w-5" />
            <span>Capture Page / Diagram</span>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => uploadInputRef.current?.click()}
            className={`flex items-center justify-center gap-2.5 rounded-xl px-4 py-3.5 font-semibold transition disabled:opacity-60 ${
              isLowVision || isVoice
                ? "min-h-[60px] border-2 text-lg"
                : "border text-sm sm:text-base"
            }`}
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-border)",
              color: "var(--app-text)",
            }}
          >
            <Upload className="h-5 w-5" />
            <span>Upload Image or PDF Slides</span>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={isScanning}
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
            disabled={isScanning}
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
              <span>Snap & Analyze</span>
            </button>
          </div>
        )}

        {pdfPreview && (
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
            style={{
              backgroundColor: "var(--app-card-elevated)",
              borderColor: "var(--app-accent)",
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: "var(--app-card)",
                  borderColor: "var(--app-accent)",
                }}
              >
                <FileText
                  className="h-5 w-5"
                  style={{ color: "var(--app-accent)" }}
                />
              </div>
              <div>
                <p className="text-sm font-bold">{pdfPreview.name}</p>
                <p className="text-xs" style={{ color: "var(--app-muted)" }}>
                  PDF Document • {pdfPreview.sizeLabel}
                </p>
              </div>
            </div>
            {isScanning && (
              <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Reading PDF & Generating Urdu Lesson...
              </span>
            )}
          </div>
        )}

        {previewUrl && (
          <div
            className="mt-4 overflow-hidden rounded-xl border"
            style={{ borderColor: "var(--app-border)" }}
          >
            <div
              className="flex items-center justify-between px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: "var(--app-card-elevated)",
                color: "var(--app-muted)",
              }}
            >
              <span className="flex items-center gap-1.5">
                <FileImage className="h-3.5 w-3.5" />
                Compressed Study Preview
              </span>
              {isScanning && (
                <span className="flex items-center gap-1.5 text-amber-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Decoding with Gemini Vision...
                </span>
              )}
            </div>
            <img
              src={previewUrl}
              alt="Scanned study material preview"
              className="max-h-64 w-full bg-zinc-950/60 object-contain"
            />
          </div>
        )}

        {isScanning && !previewUrl && !pdfPreview && (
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
              Preparing Urdu explanation and tailored practice questions...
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

      {activeLesson && (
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
                      <span>Pause Urdu Audio</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      <span>Listen in Urdu</span>
                    </>
                  )}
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
                {isSpeaking && (
                  <div className="flex h-4 items-center gap-1">
                    {[0, 1, 2, 3].map((bar) => (
                      <span
                        key={bar}
                        className="animate-wave-bar h-full w-1 rounded-full"
                        style={{
                          backgroundColor: "var(--app-accent-secondary)",
                          animationDelay: `${bar * 120}ms`,
                        }}
                      />
                    ))}
                  </div>
                )}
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
        </div>
      )}
    </div>
  );
}
