import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import {
  extractJsonFromText,
  generateContentResilient,
} from "@/lib/gemini";
import {
  insertStudySessionRecord,
  isSupabaseConfigured,
  upsertMasteryRecord,
} from "@/lib/supabase";
import type {
  BoardQuestion,
  CommunityDiscussionResource,
  DeepChapterSummary,
  DetailedChapterSection,
  DiagramBreakdownItem,
  ExternalResourcesBundle,
  GroundCitation,
  QuestionSource,
  ScanLessonResult,
  StudyWebsiteResource,
  YoutubeVideoResource,
} from "@/types";

export const maxDuration = 60;

interface RawBoardQuestion {
  type?: string;
  marks?: number;
  question?: string;
  questionUrdu?: string;
  answer?: string;
  boardReference?: string;
  source?: {
    label?: string;
    type?: string;
    url?: string;
    reference_detail?: string;
  };
}

interface ExtractedLessonPayload {
  subject: string;
  topic_title: string;
  explanation_urdu: string;
  explanation_urdu_chunks: string[];
  explanation_roman_urdu: string;
  explanation_english: string;
  key_terms: string[];
  diagram_breakdown: DiagramBreakdownItem[];
  board_questions?: RawBoardQuestion[];
  chapter_overview_urdu?: string;
  chapter_overview_english?: string;
  detailed_sections?: DetailedChapterSection[];
  high_yield_takeaways?: string[];
  audio_recap_urdu?: string;
}

interface GroundedSearchPayload {
  board_questions?: RawBoardQuestion[];
  study_websites?: Array<{
    title?: string;
    url?: string;
    domain?: string;
    why_useful?: string;
  }>;
  community_discussions?: Array<{
    title?: string;
    url?: string;
    platform?: string;
    summary?: string;
  }>;
  youtube_videos?: Array<{
    title?: string;
    channel_or_source?: string;
    url?: string;
    timestamp_or_focus_guide?: string[];
    has_verified_timestamps?: boolean;
  }>;
}

let searchQuotaCooldownUntil = 0;

function normalizeExtractedPayload(
  raw: Partial<ExtractedLessonPayload>,
  fallbackTopic: string,
  fallbackFileName: string
): ExtractedLessonPayload {
  const subject =
    typeof raw.subject === "string" && raw.subject.trim()
      ? raw.subject.trim()
      : "General Studies";
  const topicTitle =
    typeof raw.topic_title === "string" && raw.topic_title.trim()
      ? raw.topic_title.trim()
      : fallbackTopic || fallbackFileName || "Study Summary";
  const explanationEnglish =
    typeof raw.explanation_english === "string" && raw.explanation_english.trim()
      ? raw.explanation_english.trim()
      : `Structured summary for ${topicTitle}.`;
  const explanationUrdu =
    typeof raw.explanation_urdu === "string" && raw.explanation_urdu.trim()
      ? raw.explanation_urdu.trim()
      : `${topicTitle} کا خلاصہ تیار کر لیا گیا ہے۔ نیچے اہم نکات اور سوالات دیکھیں۔`;
  const rawChunks = Array.isArray(raw.explanation_urdu_chunks)
    ? raw.explanation_urdu_chunks
        .map((c) => (typeof c === "string" ? c.trim() : ""))
        .filter(Boolean)
    : [];
  const explanationUrduChunks =
    rawChunks.length > 0
      ? rawChunks
      : explanationUrdu
          .split(/(?<=[۔.!؟\n])\s+/)
          .map((c) => c.trim())
          .filter(Boolean);
  const explanationRomanUrdu =
    typeof raw.explanation_roman_urdu === "string" &&
    raw.explanation_roman_urdu.trim()
      ? raw.explanation_roman_urdu.trim()
      : explanationEnglish;
  const keyTerms = Array.isArray(raw.key_terms)
    ? raw.key_terms
        .map((k) => (typeof k === "string" ? k.trim() : ""))
        .filter(Boolean)
    : [];
  const diagramBreakdown = Array.isArray(raw.diagram_breakdown)
    ? raw.diagram_breakdown.filter(
        (d): d is DiagramBreakdownItem =>
          Boolean(d && typeof d.label === "string" && d.label.trim())
      )
    : [];
  const boardQuestions = Array.isArray(raw.board_questions)
    ? raw.board_questions
    : [];

  return {
    subject,
    topic_title: topicTitle,
    explanation_urdu: explanationUrdu,
    explanation_urdu_chunks:
      explanationUrduChunks.length > 0
        ? explanationUrduChunks
        : [explanationUrdu],
    explanation_roman_urdu: explanationRomanUrdu,
    explanation_english: explanationEnglish,
    key_terms: keyTerms,
    diagram_breakdown: diagramBreakdown,
    board_questions: boardQuestions,
    chapter_overview_urdu:
      typeof raw.chapter_overview_urdu === "string"
        ? raw.chapter_overview_urdu.trim()
        : undefined,
    chapter_overview_english:
      typeof raw.chapter_overview_english === "string"
        ? raw.chapter_overview_english.trim()
        : undefined,
    detailed_sections: Array.isArray(raw.detailed_sections)
      ? raw.detailed_sections
      : undefined,
    high_yield_takeaways: Array.isArray(raw.high_yield_takeaways)
      ? raw.high_yield_takeaways
      : undefined,
    audio_recap_urdu:
      typeof raw.audio_recap_urdu === "string"
        ? raw.audio_recap_urdu.trim()
        : undefined,
  };
}

function isRetryableScanError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /5\d\d|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|Unable to parse structured JSON|empty response|TIMEOUT|fetch failed/i.test(
    msg
  );
}

function stripDataUrlPrefix(base64Input: string): string {
  const commaIdx = base64Input.indexOf(",");
  if (base64Input.startsWith("data:") && commaIdx !== -1) {
    return base64Input.slice(commaIdx + 1);
  }
  return base64Input;
}

function buildPedagogyGuidance(studyLevel: string, examFocus: string): string {
  const levelLower = studyLevel.toLowerCase();
  const focusLower = examFocus.toLowerCase();

  if (
    levelLower.includes("entry") ||
    focusLower.includes("entry test") ||
    focusLower.includes("mcq")
  ) {
    return `Learner Mode: Competitive Entry Test Prep (${studyLevel} — ${examFocus}).
- Highlight high-yield memory shortcuts, quick formulas, and common exam traps in explanation_english and explanation_urdu.
- In board_questions, generate 4 practice MCQs (type: "mcq", marks: 1) each formatted with A/B/C/D options inside "question" and concise solution in "answer".`;
  }

  if (
    levelLower.includes("university") ||
    focusLower.includes("university")
  ) {
    return `Learner Mode: University / Higher Education (${studyLevel} — ${examFocus}).
- Include deeper conceptual intuition, formal terminology, and real-world technical/engineering examples.
- In board_questions, generate 2 conceptual short questions (type: "short", marks: 3) and 2 analytical university exam questions (type: "analytical", marks: 5) with rigorous solutions.`;
  }

  if (focusLower.includes("o / a") || focusLower.includes("concept mastery")) {
    return `Learner Mode: Deep Conceptual Mastery (${studyLevel} — ${examFocus}).
- Explain clearly step-by-step from first principles with intuitive Urdu analogies and precise terminology.
- In board_questions, generate 2 short structured questions (type: "short", marks: 3) and 2 extended analytical questions (type: "long", marks: 5) with clear marking-scheme style answers.`;
  }

  return `Learner Mode: School / College Board Exam Prep (${studyLevel} — ${examFocus}).
- Provide clear step-by-step textbook-aligned explanations.
- In board_questions, generate 2 short (type: "short", marks: 3) and 2 long (type: "long", marks: 5) exam questions with concise, high-scoring model answers.`;
}

function normalizeQuestionType(
  rawType: string | undefined,
  marks: number | undefined
): BoardQuestion["type"] {
  if (rawType === "mcq" || marks === 1) {
    return "mcq";
  }
  if (rawType === "analytical") {
    return "analytical";
  }
  if (rawType === "long" || marks === 5) {
    return "long";
  }
  return "short";
}

function normalizeQuestionSource(
  rawSource: RawBoardQuestion["source"],
  context: {
    hasUploadedDocument: boolean;
    fileName?: string;
    studyLevel: string;
    verifiedUrls: Set<string>;
  }
): QuestionSource {
  const rawType = rawSource?.type;
  const candidateUrl =
    typeof rawSource?.url === "string" &&
    context.verifiedUrls.has(rawSource.url.trim())
      ? rawSource.url.trim()
      : undefined;

  if (rawType === "verified_web" && candidateUrl) {
    let domain = rawSource?.label || "Verified Web Source";
    try {
      domain = new URL(candidateUrl).hostname.replace(/^www\./, "");
    } catch {
      domain = rawSource?.label || "Verified Web Source";
    }
    return {
      label: `Source: ${domain}`,
      type: "verified_web",
      url: candidateUrl,
      reference_detail: rawSource?.reference_detail,
    };
  }

  if (
    context.hasUploadedDocument &&
    (rawType === "uploaded_document" || !rawType)
  ) {
    const docName = context.fileName || "Uploaded Study Material";
    const refPart = rawSource?.reference_detail
      ? ` - ${rawSource.reference_detail}`
      : "";
    return {
      label: rawSource?.label || `Source: ${docName}${refPart}`,
      type: "uploaded_document",
      reference_detail: rawSource?.reference_detail,
    };
  }

  return {
    label:
      rawSource?.label || `Source: AI Exam Pattern Model - ${context.studyLevel}`,
    type: "ai_exam_model",
    reference_detail: rawSource?.reference_detail || context.studyLevel,
  };
}

function normalizeBoardQuestions(
  rawList: RawBoardQuestion[] | undefined,
  studyLevel: string,
  examFocus: string,
  citations: GroundCitation[],
  sourceContext: {
    hasUploadedDocument: boolean;
    fileName?: string;
    verifiedUrls: Set<string>;
  }
): BoardQuestion[] {
  if (!Array.isArray(rawList)) {
    return [];
  }
  return rawList
    .filter(
      (q) => q && typeof q.question === "string" && typeof q.answer === "string"
    )
    .map((q) => {
      const normalizedType = normalizeQuestionType(q.type, q.marks);
      const defaultMarks =
        normalizedType === "mcq"
          ? 1
          : normalizedType === "long" || normalizedType === "analytical"
            ? 5
            : 3;
      const resolvedMarks =
        typeof q.marks === "number" && q.marks > 0 ? q.marks : defaultMarks;
      return {
        type: normalizedType,
        marks: resolvedMarks,
        question: q.question as string,
        questionUrdu:
          typeof q.questionUrdu === "string" ? q.questionUrdu : undefined,
        answer: q.answer as string,
        boardReference:
          typeof q.boardReference === "string"
            ? q.boardReference
            : examFocus && examFocus !== "General"
              ? `${studyLevel} • ${examFocus}`
              : studyLevel,
        source: normalizeQuestionSource(q.source, {
          ...sourceContext,
          studyLevel,
        }),
        sourceUrls: citations.slice(0, 3),
      };
    });
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}

function stripFabricatedTimestamps(items: string[] | undefined): {
  cleaned: string[];
  hasVerified: boolean;
} {
  if (!Array.isArray(items) || items.length === 0) {
    return { cleaned: [], hasVerified: false };
  }
  const timestampRegex = /\b\d{1,2}:\d{2}(?::\d{2})?\b/;
  const cleaned = items.map((s) => s.trim()).filter(Boolean);
  const hasVerified = cleaned.some((s) => timestampRegex.test(s));
  return { cleaned, hasVerified };
}

function extractSearchSeed(opts: {
  sampleTopic: string;
  fileName: string;
  extractedText: string;
}): string {
  if (opts.sampleTopic) {
    return opts.sampleTopic;
  }
  const cleanFile = opts.fileName
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
  const isGenericFile =
    !cleanFile || /^(captured photo|image|img|photo|scan|document)$/i.test(cleanFile);
  if (opts.extractedText) {
    const snippet = opts.extractedText
      .replace(/\s+/g, " ")
      .slice(0, 140)
      .trim();
    return !isGenericFile ? `${cleanFile} ${snippet}` : snippet;
  }
  return !isGenericFile ? cleanFile : "";
}

function classifyGroundedUrl(url: string): "youtube" | "community" | "website" {
  const lower = url.toLowerCase();
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) {
    return "youtube";
  }
  if (
    lower.includes("reddit.com") ||
    lower.includes("stackexchange.com") ||
    lower.includes("stackoverflow.com") ||
    lower.includes("quora.com")
  ) {
    return "community";
  }
  return "website";
}

function buildDeterministicFallbackResources(
  subject: string,
  topicTitle: string,
  studyLevel: string,
  current: ExternalResourcesBundle
): ExternalResourcesBundle {
  const query = encodeURIComponent(`${subject} ${topicTitle}`.trim());
  const examQuery = encodeURIComponent(
    `${subject} ${topicTitle} ${studyLevel} practice questions`.trim()
  );
  const conceptQuery = encodeURIComponent(
    `${subject} ${topicTitle} notes explained`.trim()
  );

  const study_websites: StudyWebsiteResource[] = [...current.study_websites];
  const fallbackWebsites: StudyWebsiteResource[] = [
    {
      title: `Practice Questions & Past Paper Guides: ${topicTitle}`,
      url: `https://www.google.com/search?q=${examQuery}`,
      domain: "google.com/search",
      why_useful: `Find exam-style practice questions, solved examples, and revision notes for ${studyLevel}.`,
      isFallbackSearch: true,
    },
    {
      title: `Khan Academy & Reference Guides: ${topicTitle}`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`site:khanacademy.org OR site:libretexts.org OR site:geeksforgeeks.org ${subject} ${topicTitle}`)}`,
      domain: "khanacademy / reference search",
      why_useful: `Trusted textbook-grade explanations, definitions, and interactive concept walkthroughs on ${topicTitle}.`,
      isFallbackSearch: true,
    },
    {
      title: `Quick Summary & Formula Sheet: ${topicTitle}`,
      url: `https://www.google.com/search?q=${conceptQuery}`,
      domain: "google.com/search",
      why_useful: `Step-by-step summaries and key formulas covering ${topicTitle}.`,
      isFallbackSearch: true,
    },
  ];
  for (const fallback of fallbackWebsites) {
    if (study_websites.length >= 2) {
      break;
    }
    if (!study_websites.some((item) => item.url === fallback.url)) {
      study_websites.push(fallback);
    }
  }

  const community_discussions: CommunityDiscussionResource[] = [
    ...current.community_discussions,
  ];
  const fallbackDiscussions: CommunityDiscussionResource[] = [
    {
      title: `Reddit Student Discussions: ${topicTitle}`,
      url: `https://www.reddit.com/search/?q=${query}`,
      platform: "Reddit",
      summary: `Explore real student questions, intuitive breakdowns, and common mistakes on ${topicTitle}.`,
      isFallbackSearch: true,
    },
    {
      title: `Reddit Intuition & Exam Help: ${topicTitle}`,
      url: `https://www.reddit.com/search/?q=${encodeURIComponent(`${subject} ${topicTitle} intuition OR exam tips`)}`,
      platform: "Reddit",
      summary: `Peer explanations and study strategies shared by students learning ${subject}.`,
      isFallbackSearch: true,
    },
  ];
  for (const fallback of fallbackDiscussions) {
    if (community_discussions.length >= 2) {
      break;
    }
    if (!community_discussions.some((item) => item.url === fallback.url)) {
      community_discussions.push(fallback);
    }
  }

  const youtube_videos: YoutubeVideoResource[] = [...current.youtube_videos];
  const fallbackVideos: YoutubeVideoResource[] = [
    {
      title: `YouTube Video Lectures: ${topicTitle}`,
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${subject} ${topicTitle} lecture explanation`)}`,
      channel_or_source: "youtube.com",
      timestamp_or_focus_guide: [
        `Core intuition and clear visual walkthrough of ${topicTitle}`,
        "Step-by-step derivation and solved examples",
      ],
      hasVerifiedTimestamps: false,
      isFallbackSearch: true,
    },
    {
      title: `YouTube Urdu / Hindi Crash Revision: ${topicTitle}`,
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${subject} ${topicTitle} urdu hindi explanation numericals`)}`,
      channel_or_source: "youtube.com",
      timestamp_or_focus_guide: [
        `Easy Urdu/Hindi conceptual revision of ${topicTitle}`,
        "Common exam traps and quick problem solving",
      ],
      hasVerifiedTimestamps: false,
      isFallbackSearch: true,
    },
  ];
  for (const fallback of fallbackVideos) {
    if (youtube_videos.length >= 2) {
      break;
    }
    if (!youtube_videos.some((item) => item.url === fallback.url)) {
      youtube_videos.push(fallback);
    }
  }

  return {
    study_websites,
    community_discussions,
    youtube_videos,
  };
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 503 }
      );
    }

    const requestStartedAt = Date.now();

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured on the server." },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      studentId?: string;
      studentName?: string;
      board?: string;
      grade?: string;
      studyLevel?: string;
      examFocus?: string;
      imageBase64?: string;
      fileBase64?: string;
      mimeType?: string;
      sampleTopic?: string;
      extractedText?: string;
      fileName?: string;
      documentType?: string;
      pageCount?: number;
    };

    const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
    const studentName =
      typeof body.studentName === "string" ? body.studentName.trim() : "";
    const examFocus =
      typeof body.examFocus === "string" && body.examFocus.trim()
        ? body.examFocus.trim()
        : typeof body.board === "string" && body.board.trim()
          ? body.board.trim()
          : "General";
    const studyLevel =
      typeof body.studyLevel === "string" && body.studyLevel.trim()
        ? body.studyLevel.trim()
        : typeof body.grade === "string"
          ? body.grade.trim()
          : "";
    const rawMediaBase64 =
      typeof body.fileBase64 === "string" && body.fileBase64.trim()
        ? body.fileBase64.trim()
        : typeof body.imageBase64 === "string"
          ? body.imageBase64.trim()
          : "";
    const mediaBase64 = rawMediaBase64 ? stripDataUrlPrefix(rawMediaBase64) : "";
    const mimeType =
      typeof body.mimeType === "string" && body.mimeType.trim()
        ? body.mimeType.trim()
        : "image/jpeg";
    const sampleTopic =
      typeof body.sampleTopic === "string" ? body.sampleTopic.trim() : "";
    const extractedText =
      typeof body.extractedText === "string"
        ? body.extractedText.trim().slice(0, 45000)
        : "";
    const fileName =
      typeof body.fileName === "string" ? body.fileName.trim() : "";
    const documentType =
      typeof body.documentType === "string" ? body.documentType.trim() : "";
    const pageCount =
      typeof body.pageCount === "number" ? body.pageCount : undefined;

    if (!studentId || !studyLevel) {
      return NextResponse.json(
        {
          error: "studentId and studyLevel (grade) are required.",
        },
        { status: 400 }
      );
    }

    if (!mediaBase64 && !extractedText && !sampleTopic) {
      return NextResponse.json(
        {
          error:
            "Provide an image/PDF (imageBase64 or fileBase64), extractedText, or sampleTopic.",
        },
        { status: 400 }
      );
    }

    const isPdf = mimeType === "application/pdf";
    const hasUploadedDocument = Boolean(extractedText || isPdf || fileName);
    const isLengthyChapter =
      extractedText.length > 2200 ||
      (typeof pageCount === "number" && pageCount >= 3) ||
      (isPdf && mediaBase64.length > 350000);

    const greetingContext = studentName
      ? `Address the learner warmly by name "${studentName}" in the opening Urdu sentence.`
      : "";
    const pedagogyGuidance = buildPedagogyGuidance(studyLevel, examFocus);

    const docContextHeader = fileName
      ? `Document: ${fileName}${documentType ? ` (${documentType})` : ""}${pageCount ? ` • ${pageCount} pages/slides` : ""}`
      : "Uploaded study document";

    const deepChapterInstructions = isLengthyChapter
      ? `
DEEP CHAPTER SUMMARY MODE ACTIVE (Lengthy Document / Multi-Page Chapter):
You MUST also populate:
- chapter_overview_urdu: Big-picture roadmap of the entire chapter in clear Urdu script.
- chapter_overview_english: Big-picture roadmap of the entire chapter in English.
- detailed_sections: Array of 3 to 7 structured sections covering ALL major subtopics/sections in the document so nothing important is skipped. Each section needs:
  * heading (subtopic title)
  * key_points_urdu (2 to 4 concise Urdu bullet points)
  * key_points_english (2 to 4 concise English bullet points)
  * important_formula_or_rule (optional key rule, theorem, syntax, or formula)
  * source_reference (e.g. "Uploaded ${fileName || "Document"} - Section / Page X")
- high_yield_takeaways: 4 to 6 exam-critical definitions, formulas, or facts.
- audio_recap_urdu: A focused 45 to 60 second spoken Urdu recap script written in warm conversational male Pakistani teacher phrasing suitable for TTS.`
      : "";

    const sourceTagInstruction = `For EVERY question in board_questions, set "source": { "label": "...", "type": "${hasUploadedDocument ? "uploaded_document" : "ai_exam_model"}", "reference_detail": "..." } accurately identifying which section/page of the uploaded material or exam pattern it comes from.`;

    const step1Prompt = mediaBase64
      ? `Teach ${studyLevel} (${examFocus}). ${greetingContext}
${pedagogyGuidance}
${deepChapterInstructions}
${sourceTagInstruction}

Analyze the attached ${isPdf ? "PDF document" : "study image"}${sampleTopic ? ` (${sampleTopic})` : ""} concisely and return JSON:
1) subject & topic_title.
2) explanation_urdu: 2-3 crisp Urdu script sentences.
3) explanation_urdu_chunks: 2-3 short Urdu sentences.
4) explanation_roman_urdu: Matching Roman Urdu.
5) explanation_english: Concise English summary for ${studyLevel}.
6) key_terms: 3-4 key terms/formulas.
7) diagram_breakdown: 2-3 concepts with label, roleUrdu, roleEnglish.
8) board_questions: 2-3 tailored practice questions.`
      : extractedText
        ? `Teach ${studyLevel} (${examFocus}). ${greetingContext}
${pedagogyGuidance}
${deepChapterInstructions}
${sourceTagInstruction}

Analyze ${docContextHeader}:
"""
${extractedText}
"""

Return JSON with:
1) subject & topic_title.
2) explanation_urdu: 3-4 crisp TTS-friendly Urdu script sentences.
3) explanation_urdu_chunks: 3-4 short Urdu sentences.
4) explanation_roman_urdu: Matching Roman Urdu.
5) explanation_english: Concise English summary for ${studyLevel}.
6) key_terms: 4-5 key terms/formulas.
7) diagram_breakdown: 2-4 concepts with label, roleUrdu, roleEnglish.
8) board_questions: Tailored practice questions.`
        : `Teach ${studyLevel} (${examFocus}). ${greetingContext}
${pedagogyGuidance}
${sourceTagInstruction}

Topic: "${sampleTopic}"
Return JSON with subject, topic_title, explanation_urdu (3-4 crisp Urdu sentences), explanation_urdu_chunks (3-4 chunks), explanation_roman_urdu, explanation_english, key_terms (4-5 items), diagram_breakdown (2-4 items), and board_questions.`;

    const step1Contents = mediaBase64
      ? [
          {
            role: "user",
            parts: [
              { text: step1Prompt },
              {
                inlineData: {
                  data: mediaBase64,
                  mimeType,
                },
              },
            ],
          },
        ]
      : step1Prompt;

    const schemaProperties: Record<string, object> = {
      subject: { type: Type.STRING },
      topic_title: { type: Type.STRING },
      explanation_urdu: { type: Type.STRING },
      explanation_urdu_chunks: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      explanation_roman_urdu: { type: Type.STRING },
      explanation_english: { type: Type.STRING },
      key_terms: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      diagram_breakdown: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING },
            roleUrdu: { type: Type.STRING },
            roleEnglish: { type: Type.STRING },
          },
          required: ["label", "roleUrdu", "roleEnglish"],
        },
      },
      board_questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: { type: Type.STRING },
            marks: { type: Type.NUMBER },
            question: { type: Type.STRING },
            questionUrdu: { type: Type.STRING },
            answer: { type: Type.STRING },
            boardReference: { type: Type.STRING },
            source: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                type: { type: Type.STRING },
                reference_detail: { type: Type.STRING },
              },
            },
          },
          required: ["type", "marks", "question", "answer"],
        },
      },
    };

    if (isLengthyChapter) {
      schemaProperties.chapter_overview_urdu = { type: Type.STRING };
      schemaProperties.chapter_overview_english = { type: Type.STRING };
      schemaProperties.detailed_sections = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            heading: { type: Type.STRING },
            key_points_urdu: { type: Type.ARRAY, items: { type: Type.STRING } },
            key_points_english: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            important_formula_or_rule: { type: Type.STRING },
            source_reference: { type: Type.STRING },
          },
          required: [
            "heading",
            "key_points_urdu",
            "key_points_english",
            "source_reference",
          ],
        },
      };
      schemaProperties.high_yield_takeaways = {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      };
      schemaProperties.audio_recap_urdu = { type: Type.STRING };
    }

    const requiredFields = [
      "subject",
      "topic_title",
      "explanation_urdu",
      "explanation_urdu_chunks",
      "explanation_roman_urdu",
      "explanation_english",
      "key_terms",
      "diagram_breakdown",
      "board_questions",
      ...(isLengthyChapter
        ? [
            "chapter_overview_urdu",
            "chapter_overview_english",
            "detailed_sections",
            "high_yield_takeaways",
            "audio_recap_urdu",
          ]
        : []),
    ];

    const runGroundedSearch = async (topicQuery: string) => {
      const foundCitations: GroundCitation[] = [];
      const foundUrls = new Set<string>();
      const bundle: ExternalResourcesBundle = {
        study_websites: [],
        community_discussions: [],
        youtube_videos: [],
      };

      if (!topicQuery || Date.now() < searchQuotaCooldownUntil) {
        return { foundCitations, foundUrls, bundle };
      }

      const step2Prompt = `Search verified web resources for ${studyLevel} on: "${topicQuery}".
Specifically search for:
1) youtube_videos: 2 YouTube lecture/tutorial videos on youtube.com or youtu.be (include mm:ss timestamps ONLY if explicitly seen in the snippet, otherwise list focus concepts without inventing timestamps)
2) community_discussions: 2 Reddit discussions (reddit.com) or StackExchange threads on student confusions for this topic
3) study_websites: 2 reputable educational websites or practice question pages.
Return ONLY valid JSON:
{
  "study_websites": [{ "title": "...", "url": "https://...", "domain": "...", "why_useful": "..." }],
  "community_discussions": [{ "title": "...", "url": "https://...", "platform": "Reddit", "summary": "..." }],
  "youtube_videos": [{ "title": "...", "channel_or_source": "...", "url": "https://...", "timestamp_or_focus_guide": ["..."], "has_verified_timestamps": false }]
}`;

      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("SEARCH_TIMEOUT")), 2500)
        );
        const step2Response = await Promise.race([
          generateContentResilient({
            preferFast: true,
            noRetryOnQuota: true,
            timeoutMs: 2500,
            contents: step2Prompt,
            config: {
              thinkingConfig: { thinkingBudget: 0 },
              tools: [{ googleSearch: {} }],
            },
          }),
          timeoutPromise,
        ]);

        const groundingChunks =
          step2Response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

        for (const chunk of groundingChunks) {
          const uri = chunk.web?.uri?.trim();
          if (uri && !foundUrls.has(uri)) {
            foundUrls.add(uri);
            foundCitations.push({
              title: chunk.web?.title || extractDomain(uri),
              uri,
            });
          }
        }

        const usedUrls = new Set<string>();
        const step2Text = step2Response.text ?? "";
        if (step2Text) {
          try {
            const parsedSearch =
              extractJsonFromText<GroundedSearchPayload>(step2Text);

            if (Array.isArray(parsedSearch.study_websites)) {
              for (const w of parsedSearch.study_websites) {
                const u = typeof w?.url === "string" ? w.url.trim() : "";
                if (u && foundUrls.has(u) && typeof w.title === "string") {
                  usedUrls.add(u);
                  bundle.study_websites.push({
                    title: w.title,
                    url: u,
                    domain: w.domain || extractDomain(u),
                    why_useful: w.why_useful || "Verified educational website.",
                    isFallbackSearch: false,
                  });
                }
              }
            }

            if (Array.isArray(parsedSearch.community_discussions)) {
              for (const d of parsedSearch.community_discussions) {
                const u = typeof d?.url === "string" ? d.url.trim() : "";
                if (u && foundUrls.has(u) && typeof d.title === "string") {
                  usedUrls.add(u);
                  bundle.community_discussions.push({
                    title: d.title,
                    url: u,
                    platform: d.platform || extractDomain(u),
                    summary: d.summary || "Community student discussion.",
                    isFallbackSearch: false,
                  });
                }
              }
            }

            if (Array.isArray(parsedSearch.youtube_videos)) {
              for (const v of parsedSearch.youtube_videos) {
                const u = typeof v?.url === "string" ? v.url.trim() : "";
                if (u && foundUrls.has(u) && typeof v.title === "string") {
                  usedUrls.add(u);
                  const { cleaned, hasVerified } = stripFabricatedTimestamps(
                    v.timestamp_or_focus_guide
                  );
                  bundle.youtube_videos.push({
                    title: v.title,
                    channel_or_source: v.channel_or_source || "YouTube",
                    url: u,
                    timestamp_or_focus_guide: cleaned,
                    hasVerifiedTimestamps:
                      Boolean(v.has_verified_timestamps) && hasVerified,
                    isFallbackSearch: false,
                  });
                }
              }
            }
          } catch {
            usedUrls.clear();
          }
        }

        for (const cite of foundCitations) {
          if (usedUrls.has(cite.uri)) {
            continue;
          }
          const category = classifyGroundedUrl(cite.uri);
          if (category === "youtube" && bundle.youtube_videos.length < 3) {
            bundle.youtube_videos.push({
              title: cite.title || "YouTube Lecture",
              channel_or_source: extractDomain(cite.uri),
              url: cite.uri,
              timestamp_or_focus_guide: [
                `Grounded video lecture covering ${topicQuery}`,
              ],
              hasVerifiedTimestamps: false,
              isFallbackSearch: false,
            });
          } else if (
            category === "community" &&
            bundle.community_discussions.length < 3
          ) {
            bundle.community_discussions.push({
              title: cite.title || "Student Discussion Thread",
              url: cite.uri,
              platform: extractDomain(cite.uri),
              summary: "Verified community Q&A thread for common doubts.",
              isFallbackSearch: false,
            });
          } else if (
            category === "website" &&
            bundle.study_websites.length < 3
          ) {
            bundle.study_websites.push({
              title: cite.title || extractDomain(cite.uri),
              url: cite.uri,
              domain: extractDomain(cite.uri),
              why_useful: "Verified reference guide found via Google Search.",
              isFallbackSearch: false,
            });
          }
        }
      } catch (searchErr) {
        const msg =
          searchErr instanceof Error ? searchErr.message : String(searchErr);
        if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
          searchQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;
        }
      }

      return { foundCitations, foundUrls, bundle };
    };

    const searchSeed = extractSearchSeed({
      sampleTopic,
      fileName,
      extractedText,
    });

    const runStep1Once = async (): Promise<ExtractedLessonPayload> => {
      const response = await generateContentResilient({
        preferFast: true,
        timeoutMs: 18000,
        contents: step1Contents,
        config: {
          thinkingConfig: { thinkingBudget: 0 },
          maxOutputTokens: isLengthyChapter ? 3072 : 1400,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: schemaProperties,
            required: requiredFields,
          },
        },
      });
      const lessonRaw = response.text;
      if (!lessonRaw || !lessonRaw.trim()) {
        throw new Error(
          "Gemini returned an empty response during lesson extraction."
        );
      }
      const parsed = extractJsonFromText<Partial<ExtractedLessonPayload>>(
        lessonRaw
      );
      return normalizeExtractedPayload(parsed, sampleTopic, fileName);
    };

    const runStep1WithRetry = async (): Promise<ExtractedLessonPayload> => {
      try {
        return await runStep1Once();
      } catch (firstErr) {
        if (!isRetryableScanError(firstErr)) {
          throw firstErr;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return runStep1Once();
      }
    };

    const [step1Outcome, parallelSearchOutcome] = await Promise.allSettled([
      runStep1WithRetry(),
      searchSeed ? runGroundedSearch(searchSeed) : Promise.resolve(null),
    ]);

    if (step1Outcome.status === "rejected") {
      throw step1Outcome.reason;
    }

    const extracted = step1Outcome.value;

    let searchData =
      parallelSearchOutcome.status === "fulfilled" && parallelSearchOutcome.value
        ? parallelSearchOutcome.value
        : null;

    if (!searchData && Date.now() - requestStartedAt < 10000) {
      searchData = await runGroundedSearch(
        `${extracted.subject} ${extracted.topic_title}`.trim()
      );
    } else if (!searchData) {
      searchData = {
        foundCitations: [],
        foundUrls: new Set<string>(),
        bundle: {
          study_websites: [],
          community_discussions: [],
          youtube_videos: [],
        },
      };
    }

    const citations = searchData.foundCitations;
    const verifiedUrls = searchData.foundUrls;
    let externalBundle = searchData.bundle;

    let boardQuestions = normalizeBoardQuestions(
      extracted.board_questions,
      studyLevel,
      examFocus,
      citations,
      {
        hasUploadedDocument,
        fileName,
        verifiedUrls,
      }
    );

    externalBundle = buildDeterministicFallbackResources(
      extracted.subject,
      extracted.topic_title,
      studyLevel,
      externalBundle
    );

    if (citations.length > 0) {
      boardQuestions = boardQuestions.map((q) => ({
        ...q,
        sourceUrls: citations.slice(0, 3),
      }));
    }

    const deepChapter: DeepChapterSummary | null =
      isLengthyChapter &&
      Array.isArray(extracted.detailed_sections) &&
      extracted.detailed_sections.length > 0
        ? {
            isDeepChapter: true,
            chapter_overview_urdu:
              extracted.chapter_overview_urdu || extracted.explanation_urdu,
            chapter_overview_english:
              extracted.chapter_overview_english ||
              extracted.explanation_english,
            detailed_sections: extracted.detailed_sections,
            high_yield_takeaways: Array.isArray(extracted.high_yield_takeaways)
              ? extracted.high_yield_takeaways
              : extracted.key_terms,
            audio_recap_urdu:
              extracted.audio_recap_urdu || extracted.explanation_urdu,
          }
        : null;

    const [insertedSession] = await Promise.all([
      insertStudySessionRecord({
        studentId,
        subject: extracted.subject,
        topicTitle: extracted.topic_title,
        explanationUrdu: extracted.explanation_urdu,
        explanationEnglish: extracted.explanation_english,
        boardQuestions,
      }),
      upsertMasteryRecord({
        studentId,
        subject: extracted.subject,
        topicName: extracted.topic_title,
        masteryScore: 25,
        weakConcepts: [],
        revisionNotes:
          extracted.key_terms.length > 0
            ? `Key terms: ${extracted.key_terms.join(", ")}`
            : extracted.explanation_english.slice(0, 240),
        onlyIfMissing: true,
      }),
    ]);

    const result: ScanLessonResult = {
      sessionId: insertedSession.id,
      subject: extracted.subject,
      topicTitle: extracted.topic_title,
      explanationUrdu: extracted.explanation_urdu,
      explanationUrduChunks:
        extracted.explanation_urdu_chunks.length > 0
          ? extracted.explanation_urdu_chunks
          : [extracted.explanation_urdu],
      explanationRomanUrdu: extracted.explanation_roman_urdu,
      explanationEnglish: extracted.explanation_english,
      keyTerms: extracted.key_terms,
      diagramBreakdown: extracted.diagram_breakdown,
      boardQuestions,
      citations,
      deepChapter,
      externalResources: externalBundle,
      createdAt: insertedSession.created_at,
    };

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process study material.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
