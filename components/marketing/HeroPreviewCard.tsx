"use client";

import { useEffect, useState } from "react";
import { Camera, CheckCircle2, Mic, AlertTriangle, Lightbulb, Volume2 } from "lucide-react";

type PreviewTab = "scan" | "check" | "viva";

export function HeroPreviewCard() {
  const [activeTab, setActiveTab] = useState<PreviewTab>("scan");
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setActiveTab((prev) => {
        if (prev === "scan") return "check";
        if (prev === "check") return "viva";
        return "scan";
      });
    }, 4000);

    return () => clearInterval(interval);
  }, [isPaused]);

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="flex flex-col rounded-[25px] border-2 border-[#363636] bg-[#161616] p-5 transition-colors hover:border-[#FF8000] sm:p-6"
    >
      <div className="mb-4 flex flex-col items-start gap-2.5 border-b-2 border-[#363636] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-[20px] border-2 border-[#363636] bg-[#101010] p-1">
          <button
            type="button"
            onClick={() => setActiveTab("scan")}
            className={`flex items-center gap-1.5 rounded-[16px] px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === "scan"
                ? "bg-[#FFAE00] text-[#101010]"
                : "text-[#A0A0A0] hover:text-white"
            }`}
          >
            <Camera className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Scan</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("check")}
            className={`flex items-center gap-1.5 rounded-[16px] px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === "check"
                ? "bg-[#FFAE00] text-[#101010]"
                : "text-[#A0A0A0] hover:text-white"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Check</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("viva")}
            className={`flex items-center gap-1.5 rounded-[16px] px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === "viva"
                ? "bg-[#FFAE00] text-[#101010]"
                : "text-[#A0A0A0] hover:text-white"
            }`}
          >
            <Mic className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Viva</span>
          </button>
        </div>
        <span className="flex items-center gap-1 text-[11px] font-medium text-[#707070]">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Live Interactive
        </span>
      </div>

      <div className="min-h-[220px]">
        {activeTab === "scan" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#A0A0A0]">
                Topic: Newton&apos;s Second Law
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#1A1A1A] px-2.5 py-0.5 text-xs text-[#FFAE00] border border-[#363636]">
                <Volume2 className="h-3 w-3" strokeWidth={2} />
                Spoken Urdu
              </span>
            </div>

            <div
              dir="rtl"
              className="urdu-text rounded-[20px] border-2 border-[#363636] bg-[#101010] p-4 text-base text-white sm:text-lg"
              style={{ lineHeight: "2.2" }}
            >
              نیوٹن کے دوسرے قانون کے مطابق، جب کسی جسم پر غیر متوازن قوت اثر کرتی ہے تو وہ اس کی سمت میں ایکسلریشن پیدا کرتی ہے۔ یعنی F = ma۔
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <span className="rounded-[15px] border border-[#363636] bg-[#1A1A1A] px-3 py-1 text-xs text-[#E0E0E0]">
                قوت اور کمیت (Force &amp; Mass)
              </span>
              <span className="rounded-[15px] border border-[#363636] bg-[#1A1A1A] px-3 py-1 text-xs text-[#E0E0E0]">
                ایکسلریشن کا تناسب (Acceleration Ratio)
              </span>
            </div>
          </div>
        )}

        {activeTab === "check" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#A0A0A0]">
                Student Work Analysis
              </span>
              <div className="flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-0.5 text-xs font-bold text-emerald-400">
                Accuracy: 84%
              </div>
            </div>

            <div className="rounded-[20px] border-2 border-[#363636] bg-[#101010] p-3.5">
              <div className="flex items-start gap-2.5 text-xs text-[#FFAE00]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                <div>
                  <span className="font-semibold">Step 3 Miscalculation:</span>
                  <p className="mt-0.5 text-[#C0C0C0]">
                    Acceleration was calculated using grams instead of converting to kilograms (SI unit).
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-[20px] border border-[#363636] bg-[#1A1A1A] p-2.5 text-xs text-[#A0A0A0]">
              <Lightbulb className="h-4 w-4 shrink-0 text-[#FFAE00]" strokeWidth={2} />
              <span>Hint: Divide 500g by 1000 to get 0.5kg before applying F = ma.</span>
            </div>
          </div>
        )}

        {activeTab === "viva" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#A0A0A0]">
                Spoken Viva Examiner
              </span>
              <span className="flex items-center gap-1.5 text-xs text-[#FFAE00]">
                <span className="h-2 w-2 animate-ping rounded-full bg-[#FFAE00]" />
                Listening
              </span>
            </div>

            <div className="flex items-center justify-center gap-1.5 rounded-[20px] border-2 border-[#363636] bg-[#101010] py-4">
              <span className="h-4 w-1.5 animate-pulse rounded-full bg-[#FFAE00]" style={{ animationDuration: "600ms" }} />
              <span className="h-8 w-1.5 animate-pulse rounded-full bg-[#FFAE00]" style={{ animationDuration: "400ms" }} />
              <span className="h-12 w-1.5 animate-pulse rounded-full bg-[#FF8000]" style={{ animationDuration: "750ms" }} />
              <span className="h-7 w-1.5 animate-pulse rounded-full bg-[#FFAE00]" style={{ animationDuration: "500ms" }} />
              <span className="h-10 w-1.5 animate-pulse rounded-full bg-[#FF8000]" style={{ animationDuration: "650ms" }} />
              <span className="h-5 w-1.5 animate-pulse rounded-full bg-[#FFAE00]" style={{ animationDuration: "450ms" }} />
              <span className="h-3 w-1.5 animate-pulse rounded-full bg-[#FFAE00]" style={{ animationDuration: "700ms" }} />
            </div>

            <div
              dir="rtl"
              className="urdu-text rounded-[20px] border border-[#363636] bg-[#1A1A1A] p-3 text-sm text-[#FFAE00]"
              style={{ lineHeight: "2" }}
            >
              سوال: اگر ہم فورس کو دوگنا کر دیں اور کمیت وہی رہے، تو ایکسلریشن پر کیا اثر پڑے گا؟
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
