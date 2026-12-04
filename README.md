<div align="center">

<img src="./public/icons/icon.svg" alt="Aapka Teacher Logo" width="96" height="96" />

# Aapka Teacher (آپ کا ٹیچر)

**Your Bilingual Urdu & English AI Study Partner (PWA)**

[![Live App](https://img.shields.io/badge/Live_Demo-aapka--teacher.vercel.app-FFAE00?style=for-the-badge)](https://aapka-teacher.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-GenAI-F59E0B?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_PostgreSQL-10B981?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)

<p align="center">
  Built for students across <strong>School (Matric / Intermediate), College, University (BS/MS), Entry Tests, and Self-Study</strong> — combining multimodal textbook/document scanning, step-by-step homework checking, hands-free spoken Urdu viva exams, expressive Urdu/English voice narration, and adaptive mastery tracking.
</p>

[Live Site](https://aapka-teacher.vercel.app/) • [Key Features](#-key-features) • [Accessibility Modes](#-accessibility-first-design) • [Architecture](#-system-architecture) • [Quick Start](#-quick-start) • [Deployment](#-deployment-vercel--supabase)

</div>

---

## ✨ Key Features

| Module | Capabilities |
| :--- | :--- |
| **📖 Scan & Learn** | Snap a camera photo, upload images (compressed client-side), or parse documents up to **20 MB** (`PDF`, `DOCX`, `PPTX`, `TXT`, `MD`). Generates natural **Urdu (`dir="rtl"`)**, **Roman Urdu**, and **English** explanations, deep chapter-by-chapter summaries for lengthy notes, and interactive practice MCQs/questions with model solutions. |
| **✅ Check My Work** | Upload photos/documents of handwritten numericals, diagrams, or pasted code. Detects exact step-by-step mistakes, provides guided Urdu/English hints before revealing corrections, and updates weak concepts automatically. |
| **🎙️ Spoken Urdu Viva** | Interactive 4-question oral examiner conducted in natural Urdu & English with live browser **Web Speech API (`ur-PK` / `en-US`)** voice recognition, **MediaRecorder VAD** fallback, **Hands-Free Live Talk**, and automatic mastery updates. |
| **💬 Ask Teacher (Live Topic Chat)** | Context-aware Q&A chat inside any lesson (voice + text) with live interim transcription, suggested follow-up prompts, script switcher (Urdu / Roman Urdu / English), and Google Search Grounding. |
| **🔊 Expressive Bilingual TTS** | Natural Urdu & English voice synthesis via Google Cloud Text-to-Speech with automatic Gemini Native TTS fallback, fast first-sentence chunked playback + prefetch cache, global Stop control, and `0.85x` / `1x` / `1.15x` playback speeds. |
| **🔐 Auth & Instant Guest Mode** | Persistent **Supabase Auth** (`Log In`, `Register` with strength indicator + 2-step learner onboarding, `Forgot / Reset Password` recovery flow, email verification prompt) alongside zero-signup **Try Demo / Guest Mode**. |
| **🛡️ Active Focus Guard** | Optional distraction guard that detects tab switching and turn inactivity during active lessons or vivas, gently checking in with Urdu/Roman Urdu audio prompts. |
| **📊 Mastery Dashboard & PDF Export** | Tracks subject-wise readiness, weak concepts, revision notes, and saved sessions in Supabase PostgreSQL, plus printable **A4 Bilingual PDF Study Reports**. |
| **🌐 Verified Study Links** | Surfaces Google Search–grounded links tagged as **YouTube**, **Article**, or **Docs** in a clean 2-column grid. |

---

## ♿ Accessibility & PWA Design

**Aapka Teacher** uses a flat, high-clarity dark interface (`#101010` / `#161616` / `#FFAE00`) with self-hosted `@fontsource/inter` and `@fontsource/poppins` plus RTL `Noto Nastaliq Urdu` typography, installable as a **Progressive Web App (PWA)** with four live accessibility modes:

- **Standard Mode** — Balanced dark workspace for everyday study.
- **Dyslexia-Friendly Mode** — Warm cream canvas, wider letter/word spacing, and relaxed line-height.
- **Low-Vision Mode** — Pure black & high-contrast amber borders with scaled interactive controls.
- **Voice-First Mode** — Audio-guided study flow with Spacebar play/pause shortcuts and hands-free Live Talk.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Client["Next.js 15 App Router PWA"]
        Marketing["Landing Page (/) & Auth (/auth)"]
        Workspace["Workspace (/app): Scan, Viva, Mastery"]
        Parser["Client Parser (PDF, DOCX, PPTX, Image Compression)"]
        Speech["Web Speech API + MediaRecorder VAD + Chunked TTS"]
    end

    subgraph API["Next.js API Routes (maxDuration = 60)"]
        Scan["/api/scan-lesson"]
        Check["/api/check-work"]
        Viva["/api/viva-agent"]
        Ask["/api/ask-teacher"]
        TTS["/api/tts"]
        Students["/api/students & /api/mastery"]
    end

    subgraph Cloud["AI & Persistence"]
        Gemini["Google Gemini Multi-Model Fallback + Search Grounding"]
        Voice["Google Cloud TTS / Gemini Native TTS"]
        DB[("Supabase Auth & PostgreSQL")]
    end

    Marketing --> DB
    Workspace --> Parser & Speech
    Workspace --> Scan & Check & Viva & Ask & Students
    Speech --> TTS
    Scan & Check & Viva & Ask --> Gemini
    TTS --> Voice
    Scan & Check & Viva & Students --> DB
```

---

## 🛠️ Tech Stack

- **Framework:** [Next.js 15](https://nextjs.org/) (App Router) + [React 19](https://react.dev/) + [TypeScript 5.7](https://www.typescriptlang.org/)
- **Styling & Typography:** [Tailwind CSS v4](https://tailwindcss.com/), [`@fontsource/inter`](https://www.npmjs.com/package/@fontsource/inter), [`@fontsource/poppins`](https://www.npmjs.com/package/@fontsource/poppins), [Lucide React](https://lucide.dev/)
- **AI & Search Grounding:** [`@google/genai`](https://www.npmjs.com/package/@google/genai) with multi-model fallback & per-request timeouts
- **Speech & Audio:** Browser Web Speech API (`SpeechRecognition`), Web Audio `AnalyserNode` VAD, Google Cloud TTS, Gemini Native TTS
- **Document Parsing:** `pdfjs-dist` (`.pdf`), `mammoth` (`.docx`), `jszip` (`.pptx`), canvas JPEG compression
- **Auth & Database:** [Supabase](https://supabase.com/) (`@supabase/supabase-js` Auth + PostgreSQL)

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js** `18.18+` or `20+`
- A **Google Gemini API Key** ([Google AI Studio](https://aistudio.google.com/))
- A **Supabase** project ([Supabase Dashboard](https://supabase.com/dashboard))
- *(Optional)* **Google Cloud Text-to-Speech API Key**

### 2. Clone & Install

```bash
git clone https://github.com/owaismateen/ApkaTeacher.git
cd ApkaTeacher
npm install
```

### 3. Configure Database (Supabase)

Open the **SQL Editor** in your Supabase dashboard and run [`supabase/schema.sql`](./supabase/schema.sql) to create:
- `students` — Learner profiles, study levels, and accessibility preferences
- `study_sessions` — Saved bilingual explanations and practice questions
- `mastery_tracker` — Topic mastery scores, weak concepts, and revision notes

### 4. Configure Environment Variables

Copy the example template and fill in your own keys locally:

```bash
cp .env.local.example .env.local
```

```env
GEMINI_API_KEY=
GOOGLE_CLOUD_TTS_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

> [!IMPORTANT]
> Never commit `.env.local`, `.env`, or any credential files. They are excluded in `.gitignore`.

### 5. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🔌 API Routes

| Endpoint | Method | Description |
| :--- | :---: | :--- |
| `/api/students` | `GET`, `POST` | Retrieve, create, or upsert learner profile & accessibility mode. |
| `/api/scan-lesson` | `POST` | Multimodal note/document analysis, deep chapter summaries, search grounding, and session saving. |
| `/api/check-work` | `POST` | Step-by-step error detection for handwritten solutions, diagrams, or code. |
| `/api/viva-agent` | `POST` | Spoken/text Urdu viva examiner with mastery tracker updates. |
| `/api/ask-teacher` | `POST` | Bilingual topic Q&A with voice/text support and search grounding. |
| `/api/tts` | `POST` | Expressive Urdu & English speech synthesis. |
| `/api/mastery` | `GET` | Overall readiness score, subject mastery breakdown, and saved session history. |

---

## 📂 Project Structure

```text
ApkaTeacher/
├── app/
│   ├── (auth)/
│   │   ├── auth/               # Unified Log In, Register, and Password Recovery page
│   │   ├── login/              # Redirect/entry route for /login
│   │   └── register/           # Redirect/entry route for /register
│   ├── (marketing)/
│   │   ├── layout.tsx          # Public site shell (Navbar + Footer)
│   │   └── page.tsx            # Landing page
│   ├── (workspace)/
│   │   └── app/                # Protected study workspace (Scan, Viva, Mastery)
│   ├── api/                    # Serverless Next.js API routes (maxDuration = 60)
│   ├── globals.css             # Tailwind v4 tokens & 4 accessibility themes
│   ├── layout.tsx              # Root PWA layout with self-hosted fonts & InstallAppPopup
│   └── manifest.ts             # Installable PWA manifest
├── components/
│   ├── auth/                   # AuthGate, AuthCard, LoginForm, RegisterForm, UpdatePasswordForm
│   ├── marketing/              # Navbar, Hero, BentoFeatures, HowItWorks, AccessibilityStrip, Footer
│   ├── ui/                     # BrandLogo, InstallAppPopup
│   ├── AccessibilityBar.tsx    # Workspace top bar, mode switcher, profile editor & logout
│   ├── AccessibilityProvider.tsx # Global auth-synced profile, accessibility & TTS provider
│   ├── AskTeacherPanel.tsx     # Live topic Q&A chat + Live Talk Mode
│   ├── MasteryDashboardTab.tsx # Analytics, weak concepts & saved sessions
│   ├── ScanLearnTab.tsx        # Scan & Learn + Check My Work workspace
│   └── VivaTab.tsx             # Spoken Urdu Viva interface
├── hooks/
│   ├── useStudyFocusGuard.ts   # Tab-switch & idle check-in hook
│   └── useVoiceRecorderVad.ts  # Web Speech API + MediaRecorder VAD fallback hook
├── lib/
│   ├── auth/                   # Browser Supabase client, guest state, password strength & error helpers
│   ├── audioController.ts      # Chunked TTS playback & prefetch cache
│   ├── documentParser.ts       # Client-side PDF, DOCX, PPTX, TXT & MD parser
│   ├── gemini.ts               # Multi-model resilient Gemini client with per-attempt timeouts
│   ├── pdfReport.ts            # Printable bilingual PDF report exporter
│   ├── samplePages.ts          # Built-in sample study presets & mistake examples
│   └── supabase.ts             # Typed Supabase client & foreign-key safe DB helpers
├── public/
│   └── icons/                  # SVG & PNG PWA app icons (192x192, 512x512)
├── supabase/
│   └── schema.sql              # PostgreSQL tables & indexes
└── types/
    └── index.ts                # Shared TypeScript interfaces
```

---

## 🌐 Deployment (Vercel + Supabase)

1. Push your repository to GitHub (excluding `.env.local` and private files).
2. Import the repository in [Vercel](https://vercel.com/new) and keep the default **Next.js** preset.
3. Under **Environment Variables**, add:
   - `GEMINI_API_KEY`
   - `GOOGLE_CLOUD_TTS_API_KEY` *(optional)*
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. After deployment, open **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to your live Vercel domain (e.g., `https://aapka-teacher.vercel.app`)
   - Add `https://aapka-teacher.vercel.app/auth` and `https://aapka-teacher.vercel.app/**` to **Redirect URLs**
5. *(Recommended for production)* Configure **Custom SMTP** under **Supabase → Project Settings → Authentication → SMTP Settings** so email verification and password reset links don't hit Supabase's default built-in hourly limit (or toggle **Confirm email** off during testing).

---

<div align="center">
  <sub>Built by <a href="https://www.linkedin.com/in/realmuhammadowais/">Owais</a> to make quality bilingual AI tutoring accessible for every learner.</sub>
</div>
