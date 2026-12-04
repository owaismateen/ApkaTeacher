<div align="center">

<img src="./public/icons/icon.svg" alt="Aapka Teacher Logo" width="96" height="96" />

# Aapka Teacher (آپ کا ٹیچر)

**Accessible Urdu + English Voice & Vision AI Study Tutor PWA**

[![Next.js](https://img.shields.io/badge/Next.js-15.2-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-GenAI-F59E0B?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-10B981?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)

<p align="center">
  Built for learners across <strong>School, College, University (BS/MS), Entry Tests (MDCAT, ECAT, NET, CSS, IELTS), and Self-Study</strong> — combining multimodal textbook/document scanning, step-by-step homework checking, hands-free spoken Urdu viva exams, expressive Urdu/English Text-to-Speech, and adaptive mastery tracking.
</p>

[Key Features](#-key-features) • [Accessibility Modes](#-accessibility-first-design) • [System Architecture](#-system-architecture) • [Quick Start](#-quick-start) • [API Reference](#-api-routes) • [Project Structure](#-project-structure)

</div>

---

## ✨ Key Features

| Module | Capabilities |
| :--- | :--- |
| **📖 Scan & Learn** | Snap textbook pages via live camera, upload images, or parse documents up to **20 MB** (`PDF`, `DOCX`, `PPTX`, `TXT`, `MD`). Generates clear **Urdu (`dir="rtl"`) + English** explanations, deep chapter-by-chapter summaries for long PDFs, and exam-ready practice questions. |
| **✅ Check My Work** | Upload handwritten math solutions, circuit diagrams, documents, or pasted code. Detects exact step-by-step mistakes, provides **guided Urdu hints** before revealing corrections, and logs weak concepts automatically. |
| **🎙️ Spoken Urdu Viva** | Interactive 3–4 question oral exam conducted in natural Urdu & English. Features **Hands-Free Live Talk Mode** with real-time Web Audio Voice Activity Detection (VAD), Spacebar push-to-talk, and autonomous Gemini tool-calling to update mastery scores. |
| **💬 Ask Your Teacher** | Live context-aware Q&A panel (voice + text) grounded on your active study topic, complete with follow-up suggestion chips, script toggles (Urdu / Roman Urdu / English), and optional Google Search Grounding. |
| **🔊 Expressive Bilingual TTS** | Natural Urdu & English speech synthesis powered by Google Cloud SSML TTS with automatic fallback to **Gemini Native Audio TTS**, sentence-chunked streaming playback, client-side audio caching, and `0.85x` / `1x` / `1.15x` speed controls. |
| **🛡️ Active Focus Guard** | Optional study companion that detects tab/window switching (`15s` cooldown) and `15s` turn inactivity during Viva or Live Q&A, gently prompting the learner back on track with Urdu voice alerts. |
| **📊 Mastery & PDF Reports** | Tracks readiness scores, subject-wise progress bars, weak concepts, and recent sessions in Supabase — plus one-click printable **A4 Bilingual (`Noto Nastaliq Urdu` + `Inter`) PDF Study Reports**. |
| **🌐 Verified Study Links** | Surfaces grounded external resources across **YouTube Videos**, **Reddit & Community Discussions**, and **Educational Websites** using Google Search Grounding. |

---

## ♿ Accessibility-First Design

**Aapka Teacher** is built from the ground up as an installable Progressive Web App (PWA) with four real-time accessibility modes switchable from the top bar at any time:

- **Standard Mode** — Clean high-clarity dark interface with RTL Nastaliq/Naskh Urdu rendering and geometric icons.
- **Dyslexia-Friendly Mode** — Widened letter/word spacing, relaxed line-height, and reduced visual crowding for effortless reading.
- **Low-Vision Mode** — High-contrast typography, enlarged UI controls, thicker focus rings, and scaled text hierarchy.
- **Voice-First Mode** — Hands-free audio guidance, Spacebar voice recording shortcuts, automatic spoken responses, and Live Talk VAD auto-send.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Client["Next.js 15 PWA Client"]
        UI["Scan & Learn • Check Work • Viva • Mastery"]
        Parser["Browser Parser (PDF, DOCX, PPTX, MD)"]
        Audio["Web Audio VAD + Streaming TTS Cache"]
    end

    subgraph API["Next.js App Router API"]
        Scan["/api/scan-lesson"]
        Check["/api/check-work"]
        Viva["/api/viva-agent"]
        Ask["/api/ask-teacher"]
        TTS["/api/tts"]
        Mastery["/api/mastery & /api/students"]
    end

    subgraph Cloud["AI & Persistence"]
        Gemini["Google Gemini Flash + Search Grounding"]
        Voice["Google Cloud SSML & Gemini Native TTS"]
        DB[("Supabase PostgreSQL")]
    end

    UI --> Parser
    UI <--> Audio
    UI --> Scan & Check & Viva & Ask & Mastery
    Audio --> TTS
    Scan & Check & Viva & Ask --> Gemini
    TTS --> Voice
    Scan & Check & Viva & Mastery --> DB
```

---

## 🛠️ Tech Stack

- **Framework:** [Next.js 15](https://nextjs.org/) (App Router) + [React 19](https://react.dev/) + [TypeScript 5.7](https://www.typescriptlang.org/)
- **Styling & Icons:** [Tailwind CSS v4](https://tailwindcss.com/) + [Lucide React](https://lucide.dev/)
- **AI & Multimodal Reasoning:** [`@google/genai`](https://www.npmjs.com/package/@google/genai) (Vision, Structured JSON, Search Grounding, Function Calling)
- **Speech & Audio:** Google Cloud Text-to-Speech (SSML), Gemini Native TTS, Web Audio API (`AnalyserNode` VAD & live waveform visualizer)
- **Document Parsing:** `pdfjs-dist` (`.pdf`), `mammoth` (`.docx`), `jszip` (`.pptx`), native text/markdown readers
- **Database:** [Supabase](https://supabase.com/) (`@supabase/supabase-js` PostgreSQL)

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js** `18.18+` or `20+`
- A **Google Gemini API Key** ([Google AI Studio](https://aistudio.google.com/))
- A **Supabase** project ([Supabase Dashboard](https://supabase.com/dashboard))
- *(Optional)* **Google Cloud Text-to-Speech API Key** (falls back to Gemini Native TTS automatically if omitted)

### 2. Clone & Install

```bash
git clone https://github.com/owaismateen/ApkaTeacher.git
cd ApkaTeacher
npm install
```

### 3. Configure Database (Supabase)

Open the **SQL Editor** in your Supabase dashboard and run the schema located in [`supabase/schema.sql`](./supabase/schema.sql) to create the required tables and indexes:

- `students` — Learner profiles, study levels, and preferred accessibility mode
- `study_sessions` — Saved bilingual topic explanations and practice questions
- `mastery_tracker` — Per-topic mastery scores, weak concepts, and revision notes

### 4. Configure Environment Variables

Copy the example environment file and fill in your credentials:

```bash
cp .env.local.example .env.local
```

```env
GEMINI_API_KEY=your_gemini_api_key_here
GOOGLE_CLOUD_TTS_API_KEY=your_optional_google_cloud_tts_key_here
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
```

> [!IMPORTANT]
> Never commit `.env.local` to version control. It is pre-configured in `.gitignore` to keep your API keys safe.

### 5. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

> [!TIP]
> No textbook handy? Use the built-in **Sample Pages & Mistake Presets** inside **Scan & Learn** and **Check My Work** to test lessons, viva exams, and step-by-step grading right away.

---

## 🔌 API Routes

| Endpoint | Method | Description |
| :--- | :---: | :--- |
| `/api/students` | `GET`, `POST`, `PATCH` | Create, retrieve, or update learner profile & accessibility preferences. |
| `/api/scan-lesson` | `POST` | Multimodal lesson analysis, deep chapter summaries, grounded web resources, and session persistence. |
| `/api/check-work` | `POST` | Step-by-step grading for handwritten math, diagrams, documents, or code with Urdu hints. |
| `/api/viva-agent` | `POST` | Spoken/text Urdu viva examiner with audio transcription and autonomous `update_mastery_tracker` tool calls. |
| `/api/ask-teacher` | `POST` | Conversational bilingual topic Q&A with voice/text support and search grounding. |
| `/api/tts` | `POST` | Expressive SSML & Gemini Native Urdu/English speech synthesis. |
| `/api/mastery` | `GET` | Aggregated readiness score, topic mastery breakdown, weak concepts, and study history. |

---

## 📂 Project Structure

```text
ApkaTeacher/
├── app/
│   ├── api/
│   │   ├── ask-teacher/        # Context-aware voice & text Q&A endpoint
│   │   ├── check-work/         # Step-by-step homework & code mistake checker
│   │   ├── mastery/            # Readiness & mastery aggregation endpoint
│   │   ├── scan-lesson/        # Multimodal lesson scanner & search grounding
│   │   ├── students/           # Learner onboarding & profile management
│   │   ├── tts/                # Bilingual SSML + Gemini Native TTS synthesis
│   │   └── viva-agent/         # Oral Urdu viva agent with function calling
│   ├── globals.css             # Tailwind v4 & 4-mode accessibility theme tokens
│   ├── layout.tsx              # Root PWA shell & metadata
│   ├── manifest.ts             # Installable PWA web manifest
│   └── page.tsx                # Main workspace navigation
├── components/
│   ├── AccessibilityBar.tsx    # Mode switcher, profile editor & audio controls
│   ├── AccessibilityProvider.tsx # Global a11y context & streaming TTS engine
│   ├── AskTeacherPanel.tsx     # Live topic Q&A chat + Live Talk Mode
│   ├── AudioVisualizer.tsx     # Real-time Web Audio waveform visualizer
│   ├── FocusGuardBanner.tsx    # Active Focus Guard status & alert banner
│   ├── MasteryDashboardTab.tsx # Progress analytics & PDF export trigger
│   ├── OnboardingCard.tsx      # Streamlined learner onboarding modal/card
│   ├── ScanLearnTab.tsx        # Dual Scan & Learn + Check My Work workspace
│   └── VivaTab.tsx             # Interactive spoken Urdu viva interface
├── hooks/
│   ├── useStudyFocusGuard.ts   # Tab-switch & inactivity detection hook
│   └── useVoiceRecorderVad.ts  # Opus/WebM recorder with Voice Activity Detection
├── lib/
│   ├── audioController.ts      # Audio playback lifecycle controller
│   ├── documentParser.ts       # Client-side PDF, DOCX, PPTX, TXT & MD parser
│   ├── gemini.ts               # Resilient Gemini client with retry & fallback
│   ├── pdfReport.ts            # Printable A4 Urdu/English HTML-to-PDF generator
│   ├── samplePages.ts          # Built-in sample textbook & homework presets
│   └── supabase.ts             # Typed Supabase client helpers
├── public/
│   └── icons/icon.svg          # App vector emblem & PWA icon
├── supabase/
│   └── schema.sql              # PostgreSQL schema & indexes
└── types/
    └── index.ts                # Shared TypeScript interfaces
```

---

## 🌐 Deployment (Vercel)

1. Push the repository to GitHub.
2. Import the project in [Vercel](https://vercel.com/new).
3. Add `GEMINI_API_KEY`, `GOOGLE_CLOUD_TTS_API_KEY` *(optional)*, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under **Project Settings → Environment Variables**.
4. Deploy — AI and TTS routes are pre-configured with `maxDuration = 60` and client-side payload compression for smooth serverless execution.

---

<div align="center">
  <sub>Built with care to make quality bilingual AI tutoring accessible for every learner.</sub>
</div>
