"use client";

import { Camera, Volume2, Mic } from "lucide-react";

export function HowItWorks() {
  const steps = [
    {
      num: "01",
      icon: Camera,
      title: "Scan",
      description:
        "Snap a photo of your book, notebook, or upload lecture slides (PDF, DOCX, PPTX).",
    },
    {
      num: "02",
      icon: Volume2,
      title: "Learn",
      description:
        "Listen to crystal-clear Urdu voice explanations and ask doubts via live topic chat.",
    },
    {
      num: "03",
      icon: Mic,
      title: "Prove It",
      description:
        "Take a spoken viva test and solve practice questions to solidify your mastery score.",
    },
  ];

  return (
    <section id="how-it-works" className="py-8 sm:py-12">
      <div className="mb-10 text-center">
        <h2 className="font-['Poppins'] text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Three Simple Steps to Exam Mastery
        </h2>
        <p className="mt-3 text-base text-[#A0A0A0]">
          From rough textbook page to confident spoken mastery in minutes.
        </p>
      </div>

      <div className="relative grid grid-cols-1 gap-8 md:grid-cols-3">
        <div className="absolute top-12 left-[15%] right-[15%] hidden h-0.5 bg-[#363636] md:block" />

        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.num}
              className="relative z-10 flex flex-col items-center text-center"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-[25px] border-2 border-[#363636] bg-[#161616] text-[#FFAE00]">
                <Icon className="h-7 w-7" strokeWidth={2} />
              </div>
              <div className="mt-3 inline-block rounded-full bg-[#1A1A1A] px-3 py-1 text-xs font-bold text-[#FFAE00] border border-[#363636]">
                Step {step.num}
              </div>
              <h3 className="mt-3 font-['Poppins'] text-xl font-bold text-white">
                {step.title}
              </h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#A0A0A0]">
                {step.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
