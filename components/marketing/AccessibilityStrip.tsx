"use client";

import { useState } from "react";
import { Eye, Type, Volume2, Sliders, Languages } from "lucide-react";

type A11yMode = "standard" | "dyslexia" | "low-vision" | "voice";
type LangTab = "urdu" | "roman" | "english";

const SPEED_OPTIONS = ["0.85x", "1x", "1.15x"] as const;

export function AccessibilityStrip() {
  const [selectedMode, setSelectedMode] = useState<A11yMode>("standard");
  const [playbackSpeed, setPlaybackSpeed] = useState<string>("1x");
  const [langTab, setLangTab] = useState<LangTab>("urdu");

  const sampleTexts = {
    urdu: "فوٹوسنتھیسس وہ عمل ہے جس کے ذریعے پودے سورج کی روشنی، کاربن ڈائی آکسائیڈ اور پانی کو گلوکوز اور آکسیجن میں تبدیل کرتے ہیں۔",
    roman:
      "Photosynthesis woh amal hai jis ke zariye poday sooraj ki roshni, carbon dioxide aur paani ko glucose aur oxygen mein tabdeel karte hain.",
    english:
      "Photosynthesis is the process by which green plants use sunlight, carbon dioxide, and water to produce glucose and oxygen.",
  };

  const modePreviewClasses =
    selectedMode === "low-vision"
      ? "border-[#FFAE00] bg-[#000000] text-[#FFAE00] text-base sm:text-lg font-bold leading-relaxed"
      : selectedMode === "dyslexia"
        ? "border-[#363636] bg-[#1A1A1A] text-[#FFFFFF] text-sm sm:text-base tracking-wide leading-loose"
        : selectedMode === "voice"
          ? "border-[#FF8000] bg-[#101010] text-[#FFFFFF] text-sm leading-relaxed"
          : "border-[#363636] bg-[#101010] text-[#FFFFFF] text-sm leading-relaxed";

  return (
    <section id="accessibility" className="py-8 sm:py-12">
      <div className="mb-8 text-center">
        <h2 className="font-['Poppins'] text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Inclusive, Accessible &amp; Trilingual
        </h2>
        <p className="mt-3 text-base text-[#A0A0A0]">
          Adaptive sensory modes and three parallel scripts tailored to every learner.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex h-full min-w-0 w-full flex-col justify-between rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 transition-colors hover:border-[#FF8000] sm:p-8">
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#101010] text-[#FFAE00]">
                  <Sliders className="h-5 w-5" strokeWidth={2} />
                </div>
                <h3 className="font-['Poppins'] text-lg font-bold text-white sm:text-xl">
                  Accessibility modes
                </h3>
              </div>
              <span className="whitespace-nowrap rounded-full border border-[#363636] bg-[#101010] px-3 py-1 text-xs font-semibold text-[#FFAE00]">
                {playbackSpeed} Speed
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedMode("standard")}
                className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-[20px] border-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                  selectedMode === "standard"
                    ? "border-[#FFAE00] bg-[#FFAE00] text-[#101010]"
                    : "border-[#363636] bg-[#101010] text-white hover:border-[#FF8000]"
                }`}
              >
                <Sliders className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Standard</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedMode("dyslexia")}
                className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-[20px] border-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                  selectedMode === "dyslexia"
                    ? "border-[#FFAE00] bg-[#FFAE00] text-[#101010]"
                    : "border-[#363636] bg-[#101010] text-white hover:border-[#FF8000]"
                }`}
              >
                <Type className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Dyslexia</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedMode("low-vision")}
                className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-[20px] border-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                  selectedMode === "low-vision"
                    ? "border-[#FFAE00] bg-[#FFAE00] text-[#101010]"
                    : "border-[#363636] bg-[#101010] text-white hover:border-[#FF8000]"
                }`}
              >
                <Eye className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Low-Vision</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedMode("voice")}
                className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-[20px] border-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                  selectedMode === "voice"
                    ? "border-[#FFAE00] bg-[#FFAE00] text-[#101010]"
                    : "border-[#363636] bg-[#101010] text-white hover:border-[#FF8000]"
                }`}
              >
                <Volume2 className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>Voice-Only</span>
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#A0A0A0]">
                Voice Pace
              </span>
              <div className="grid grid-cols-3 gap-2">
                {SPEED_OPTIONS.map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => setPlaybackSpeed(speed)}
                    className={`whitespace-nowrap rounded-[16px] border-2 px-3 py-1.5 text-xs font-semibold transition-colors ${
                      playbackSpeed === speed
                        ? "border-[#FFAE00] bg-[#FFAE00] text-[#101010]"
                        : "border-[#363636] bg-[#101010] text-[#A0A0A0] hover:text-white"
                    }`}
                  >
                    {speed}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            className={`mt-6 rounded-[20px] border-2 p-4 transition-all ${modePreviewClasses}`}
          >
            <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider opacity-80">
              <span>Live Mode Preview</span>
              <span>{selectedMode}</span>
            </div>
            <p>
              {selectedMode === "voice"
                ? `Audio-first study guidance active at ${playbackSpeed} pace. Spoken prompts read automatically.`
                : selectedMode === "low-vision"
                  ? "High-contrast #000000 canvas, reinforced #FFAE00 borders, and oversized typography."
                  : selectedMode === "dyslexia"
                    ? "Expanded letter spacing and taller line height improve focus and reduce visual crowding."
                    : "Balanced flat dark study layout crafted for comfortable daily reading."}
            </p>
          </div>
        </div>

        <div className="flex h-full min-w-0 w-full flex-col justify-between rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 transition-colors hover:border-[#FF8000] sm:p-8">
          <div>
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#101010] text-[#FFAE00]">
                <Languages className="h-5 w-5" strokeWidth={2} />
              </div>
              <h3 className="font-['Poppins'] text-lg font-bold text-white sm:text-xl">
                Trilingual learning
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-[20px] border-2 border-[#363636] bg-[#101010] p-1.5">
              <button
                type="button"
                onClick={() => setLangTab("urdu")}
                className={`whitespace-nowrap rounded-[16px] px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  langTab === "urdu"
                    ? "bg-[#FFAE00] text-[#101010]"
                    : "text-[#A0A0A0] hover:text-white"
                }`}
              >
                Urdu
              </button>
              <button
                type="button"
                onClick={() => setLangTab("roman")}
                className={`whitespace-nowrap rounded-[16px] px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  langTab === "roman"
                    ? "bg-[#FFAE00] text-[#101010]"
                    : "text-[#A0A0A0] hover:text-white"
                }`}
              >
                Roman Urdu
              </button>
              <button
                type="button"
                onClick={() => setLangTab("english")}
                className={`whitespace-nowrap rounded-[16px] px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  langTab === "english"
                    ? "bg-[#FFAE00] text-[#101010]"
                    : "text-[#A0A0A0] hover:text-white"
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-1 flex-col justify-center rounded-[20px] border-2 border-[#363636] bg-[#101010] p-5">
            <span className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#FFAE00]">
              Biology · Photosynthesis
            </span>
            <p
              dir={langTab === "urdu" ? "rtl" : "ltr"}
              className={`text-white ${
                langTab === "urdu" ? "urdu-text text-lg" : "text-sm sm:text-base"
              }`}
              style={{
                lineHeight: langTab === "urdu" ? "2.2" : "1.8",
              }}
            >
              {sampleTexts[langTab]}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
