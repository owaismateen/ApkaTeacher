"use client";

import {
  Camera,
  Mic,
  CheckCircle2,
  MessageSquare,
  ShieldAlert,
  BarChart3,
  UploadCloud,
  Eye,
  Send,
} from "lucide-react";

const SUBJECT_MASTERY = [
  { subject: "Physics", score: 90 },
  { subject: "Calculus", score: 78 },
  { subject: "Data Structures", score: 84 },
];

export function BentoFeatures() {
  const readiness = 86;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (readiness / 100) * circumference;

  return (
    <section id="features" className="py-8 sm:py-12">
      <div className="mb-8 text-center">
        <h2 className="font-['Poppins'] text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Engineered for Deep Learning
        </h2>
        <p className="mt-3 text-base text-[#A0A0A0]">
          Comprehensive multimodal study features designed specifically for matric and intermediate curricula.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <div className="flex min-w-0 w-full flex-col justify-between rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 transition-colors hover:border-[#FF8000] md:col-span-2 lg:col-span-2">
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#101010] text-[#FFAE00]">
              <Camera className="h-5 w-5" strokeWidth={2} />
            </div>
            <h3 className="text-xl font-bold text-white">Scan &amp; learn</h3>
            <p className="mt-1 text-sm text-[#A0A0A0]">
              Upload photos, PDFs, DOCX, or PPTX slides to extract structured lessons with chunked natural Urdu voice narration.
            </p>
          </div>

          <div className="mt-6 rounded-[20px] border-2 border-[#363636] bg-[#101010] p-4">
            <div className="flex items-center gap-2 border-b border-[#363636] pb-3 text-xs text-[#A0A0A0]">
              <UploadCloud className="h-4 w-4 text-[#FFAE00]" strokeWidth={2} />
              <span>physics_ch3_notes.pdf · 2.4 MB</span>
            </div>
            <div
              dir="rtl"
              className="urdu-text mt-3 rounded-[15px] bg-[#1A1A1A] p-3 text-sm text-white"
              style={{ lineHeight: "2" }}
            >
              حرکت اور رفتار: جب کوئی جسم وقت کے ساتھ اپنی پوزیشن تبدیل کرے تو وہ حالتِ حرکت میں کہلاتا ہے۔
            </div>
          </div>
        </div>

        <div className="flex min-w-0 w-full flex-col justify-between rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 transition-colors hover:border-[#FF8000]">
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#101010] text-[#FFAE00]">
              <Mic className="h-5 w-5" strokeWidth={2} />
            </div>
            <h3 className="text-xl font-bold text-white">Spoken Urdu viva</h3>
            <p className="mt-1 text-sm text-[#A0A0A0]">
              Interactive voice examiner asking curriculum-aligned questions and assessing conceptual depth aloud.
            </p>
          </div>

          <div className="mt-6 flex flex-col items-center gap-3 rounded-[20px] border-2 border-[#363636] bg-[#101010] p-4">
            <div className="flex items-center gap-1.5 py-2">
              <span className="h-3 w-1 rounded bg-[#FFAE00]" />
              <span className="h-6 w-1 rounded bg-[#FFAE00]" />
              <span className="h-9 w-1 rounded bg-[#FF8000]" />
              <span className="h-5 w-1 rounded bg-[#FFAE00]" />
              <span className="h-2 w-1 rounded bg-[#FFAE00]" />
            </div>
            <div className="flex items-center gap-2 rounded-full border border-[#363636] bg-[#1A1A1A] px-4 py-1.5 text-xs font-semibold text-[#FFAE00]">
              <Mic className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Examiner Active</span>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 w-full flex-col justify-between rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 transition-colors hover:border-[#FF8000]">
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#101010] text-[#FFAE00]">
              <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
            </div>
            <h3 className="text-xl font-bold text-white">Check my work</h3>
            <p className="mt-1 text-sm text-[#A0A0A0]">
              Snaps your solved notebook page, highlights line-by-line mistakes, and explains the correction without giving away answers upfront.
            </p>
          </div>

          <div className="mt-6 rounded-[20px] border-2 border-[#363636] bg-[#101010] p-3.5">
            <div className="flex items-center justify-between pb-2 text-xs">
              <span className="text-[#A0A0A0]">Numerical 4.2</span>
              <span className="font-bold text-emerald-400">92% Score</span>
            </div>
            <button
              type="button"
              className="mt-2 flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[15px] border border-[#363636] bg-[#1A1A1A] py-2 text-xs font-semibold text-[#FFAE00] hover:bg-[#202020]"
            >
              <Eye className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Reveal Correct Step</span>
            </button>
          </div>
        </div>

        <div className="flex min-w-0 w-full flex-col justify-between rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 transition-colors hover:border-[#FF8000]">
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#101010] text-[#FFAE00]">
              <MessageSquare className="h-5 w-5" strokeWidth={2} />
            </div>
            <h3 className="text-xl font-bold text-white">Live topic chat</h3>
            <p className="mt-1 text-sm text-[#A0A0A0]">
              Ask follow-up questions anytime during a lesson via typing or voice with instantaneous grounded responses.
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-2 rounded-[20px] border-2 border-[#363636] bg-[#101010] p-3 text-xs">
            <div className="self-end rounded-[15px] bg-[#FFAE00] px-3 py-1.5 font-medium text-[#101010]">
              Yeh formula kab use hota hai?
            </div>
            <div className="self-start rounded-[15px] border border-[#363636] bg-[#1A1A1A] px-3 py-1.5 text-white">
              Jab acceleration constant ho aur initial velocity di gayi ho.
            </div>
            <div className="mt-1 flex items-center gap-1 rounded-[12px] border border-[#363636] bg-[#161616] px-2 py-1 text-[11px] text-[#707070]">
              <span>Type your question...</span>
              <Send className="ml-auto h-3 w-3 text-[#A0A0A0]" strokeWidth={2} />
            </div>
          </div>
        </div>

        <div className="flex min-w-0 w-full flex-col justify-between rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 transition-colors hover:border-[#FF8000]">
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#101010] text-[#FFAE00]">
              <ShieldAlert className="h-5 w-5" strokeWidth={2} />
            </div>
            <h3 className="text-xl font-bold text-white">Focus guard</h3>
            <p className="mt-1 text-sm text-[#A0A0A0]">
              Gentle audio check-in when you switch tabs to ensure you don&apos;t get stuck or confused during study sessions.
            </p>
          </div>

          <div className="mt-6 rounded-[20px] border-2 border-[#363636] bg-[#101010] p-3 text-xs">
            <div className="flex items-center gap-2 rounded-[15px] border border-[#FFAE00]/40 bg-[#FFAE00]/10 p-2.5 text-[#FFAE00]">
              <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="font-medium">Tab change kiya — koi confusion hai?</span>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 w-full flex-col justify-between rounded-[25px] border-2 border-[#363636] bg-[#161616] p-6 transition-colors hover:border-[#FF8000] md:col-span-2 lg:col-span-3">
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#101010] text-[#FFAE00]">
              <BarChart3 className="h-5 w-5" strokeWidth={2} />
            </div>
            <h3 className="text-xl font-bold text-white">Mastery dashboard</h3>
            <p className="mt-1 text-sm text-[#A0A0A0]">
              Tracks board readiness, memorization retention, and weak areas with automated quick revision notes.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 items-center gap-6 rounded-[20px] border-2 border-[#363636] bg-[#101010] p-5 sm:grid-cols-12">
            <div className="flex flex-col items-center justify-center rounded-[18px] border-2 border-[#363636] bg-[#161616] p-4 sm:col-span-4">
              <div className="relative flex h-28 w-28 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 104 104" aria-hidden="true">
                  <circle
                    cx="52"
                    cy="52"
                    r={radius}
                    fill="none"
                    stroke="#262626"
                    strokeWidth="9"
                  />
                  <circle
                    cx="52"
                    cy="52"
                    r={radius}
                    fill="none"
                    stroke="#FFAE00"
                    strokeWidth="9"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-['Poppins'] text-2xl font-bold text-[#FFAE00]">
                    {readiness}%
                  </span>
                </div>
              </div>
              <span className="mt-2 text-xs font-semibold uppercase tracking-wider text-[#A0A0A0]">
                Board Readiness
              </span>
            </div>

            <div className="flex flex-col justify-between gap-4 sm:col-span-8">
              {SUBJECT_MASTERY.map((item) => (
                <div key={item.subject} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-white">{item.subject}</span>
                    <span className="text-[#FFAE00]">{item.score}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#363636] bg-[#161616]">
                    <div
                      className="h-full rounded-full bg-[#FFAE00]"
                      style={{ width: `${item.score}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
