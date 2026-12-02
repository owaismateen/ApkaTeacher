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
  DiagramBreakdownItem,
  GroundCitation,
  ScanLessonResult,
} from "@/types";

interface RawBoardQuestion {
  type?: string;
  marks?: number;
  question?: string;
  questionUrdu?: string;
  answer?: string;
  boardReference?: string;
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
}

interface GroundedQuestionsPayload {
  board_questions: RawBoardQuestion[];
}

let searchQuotaCooldownUntil = 0;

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
- Highlight high-yield memory shortcuts, quick mental math/formulas, and common exam traps in explanation_english and explanation_urdu.
- In board_questions, generate 4 practice MCQs (type: "mcq", marks: 1) each formatted with clear A/B/C/D options inside "question" and a concise explanation of why the correct option works (and why trap options fail) inside "answer".`;
  }

  if (
    levelLower.includes("university") ||
    focusLower.includes("university")
  ) {
    return `Learner Mode: University / Higher Education (${studyLevel} — ${examFocus}).
- Include deeper conceptual intuition, formal terminology, and real-world technical or engineering examples in explanation_english and explanation_urdu.
- In board_questions, generate 2 conceptual short questions (type: "short", marks: 3) and 2 analytical/application-focused university exam questions (type: "analytical", marks: 5) with rigorous solutions.`;
  }

  if (focusLower.includes("o / a") || focusLower.includes("concept mastery")) {
    return `Learner Mode: Deep Conceptual Mastery (${studyLevel} — ${examFocus}).
- Explain clearly step-by-step from first principles with intuitive Urdu analogies and precise terminology.
- In board_questions, generate 2 short structured questions (type: "short", marks: 3) and 2 extended analytical questions (type: "long", marks: 5) with clear marking-scheme style answers.`;
  }

  return `Learner Mode: School / College Board Exam Prep (${studyLevel} — ${examFocus}).
- Provide clear step-by-step textbook-aligned explanations suitable for Pakistani board exams.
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

function normalizeBoardQuestions(
  rawList: RawBoardQuestion[] | undefined,
  studyLevel: string,
  examFocus: string,
  citations: GroundCitation[]
): BoardQuestion[] {
  if (!Array.isArray(rawList)) {
    return [];
  }
  return rawList
    .filter((q) => q && typeof q.question === "string" && typeof q.answer === "string")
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
            : `${studyLevel} • ${examFocus}`,
        sourceUrls: citations.slice(0, 3),
      };
    });
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 503 }
      );
    }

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
    };

    const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
    const studentName =
      typeof body.studentName === "string" ? body.studentName.trim() : "";
    const examFocus =
      typeof body.examFocus === "string" && body.examFocus.trim()
        ? body.examFocus.trim()
        : typeof body.board === "string"
          ? body.board.trim()
          : "";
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

    if (!studentId || !examFocus || !studyLevel) {
      return NextResponse.json(
        { error: "studentId, studyLevel (grade), and examFocus (board) are required." },
        { status: 400 }
      );
    }

    if (!mediaBase64 && !sampleTopic) {
      return NextResponse.json(
        { error: "Provide either an image/PDF (imageBase64 or fileBase64) or a sampleTopic." },
        { status: 400 }
      );
    }

    const isPdf = mimeType === "application/pdf";
    const greetingContext = studentName
      ? `Address the learner warmly by name "${studentName}" in the opening Urdu sentence.`
      : "";
    const pedagogyGuidance = buildPedagogyGuidance(studyLevel, examFocus);

    const step1Prompt = mediaBase64
      ? `You are Aapka Teacher, a male Pakistani AI study tutor teaching ${studyLevel} (${examFocus}). ${greetingContext}
${pedagogyGuidance}

Analyze the attached ${isPdf ? "PDF lecture slides / study document" : "study page, notes, or diagram image"} carefully and return structured JSON with:
1) subject and exact topic_title.
2) explanation_urdu: Clear, simple conversational Urdu in Urdu script suitable for TTS readout (3-5 concise sentences).
3) explanation_urdu_chunks: 3 to 4 short, digestible Urdu sentences/chunks.
4) explanation_roman_urdu: Conversational Roman Urdu matching the Urdu explanation.
5) explanation_english: Rich, level-appropriate English explanation tailored to ${studyLevel} and ${examFocus}.
6) key_terms: 4 to 6 essential key terms or formulas.
7) diagram_breakdown: 2 to 4 key concepts, code/algorithm steps, or diagram components with label, roleUrdu, and roleEnglish.
8) board_questions: Tailored practice questions matching the Learner Mode instructions above.`
      : `You are Aapka Teacher, a male Pakistani AI study tutor teaching ${studyLevel} (${examFocus}). ${greetingContext}
${pedagogyGuidance}

Teach this topic thoroughly:
"${sampleTopic}"

Return structured JSON with:
1) subject and exact topic_title.
2) explanation_urdu: Clear conversational Urdu in Urdu script suitable for TTS (3-5 concise sentences).
3) explanation_urdu_chunks: 3 to 4 short Urdu chunks.
4) explanation_roman_urdu: Matching Roman Urdu.
5) explanation_english: Level-appropriate English explanation tailored to ${studyLevel} and ${examFocus}.
6) key_terms: 4 to 6 key terms or formulas.
7) diagram_breakdown: 2 to 4 key concepts or diagram parts with label, roleUrdu, and roleEnglish.
8) board_questions: Tailored practice questions matching the Learner Mode instructions above.`;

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

    const step1Response = await generateContentResilient({
      preferFast: true,
      contents: step1Contents,
      config: {
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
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
                },
                required: ["type", "marks", "question", "answer"],
              },
            },
          },
          required: [
            "subject",
            "topic_title",
            "explanation_urdu",
            "explanation_urdu_chunks",
            "explanation_roman_urdu",
            "explanation_english",
            "key_terms",
            "diagram_breakdown",
            "board_questions",
          ],
        },
      },
    });

    const lessonRaw = step1Response.text;
    if (!lessonRaw) {
      throw new Error("Gemini returned an empty response during lesson extraction.");
    }

    const extracted = extractJsonFromText<ExtractedLessonPayload>(lessonRaw);

    const citations: GroundCitation[] = [];
    let boardQuestions = normalizeBoardQuestions(
      extracted.board_questions,
      studyLevel,
      examFocus,
      citations
    );

    if (Date.now() >= searchQuotaCooldownUntil) {
      const step2Prompt = `Search authentic ${studyLevel} (${examFocus}) practice questions and reference material for ${extracted.subject}: "${extracted.topic_title}". Return ONLY valid JSON:
{
  "board_questions": [
    { "type": "short", "marks": 3, "question": "...", "questionUrdu": "...", "answer": "...", "boardReference": "${studyLevel}" },
    { "type": "long", "marks": 5, "question": "...", "questionUrdu": "...", "answer": "...", "boardReference": "${examFocus}" }
  ]
}`;

      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("SEARCH_TIMEOUT")), 10000)
        );
        const step2Response = await Promise.race([
          generateContentResilient({
            preferFast: true,
            noRetryOnQuota: true,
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
        const seenUris = new Set<string>();

        for (const chunk of groundingChunks) {
          const uri = chunk.web?.uri;
          if (uri && !seenUris.has(uri)) {
            seenUris.add(uri);
            citations.push({
              title: chunk.web?.title || uri,
              uri,
            });
          }
        }

        const step2Text = step2Response.text ?? "";
        if (step2Text) {
          const parsedQuestions = extractJsonFromText<GroundedQuestionsPayload>(step2Text);
          const grounded = normalizeBoardQuestions(
            parsedQuestions.board_questions,
            studyLevel,
            examFocus,
            citations
          );
          if (grounded.length > 0 && boardQuestions.length === 0) {
            boardQuestions = grounded;
          }
        }
      } catch (searchErr) {
        const msg = searchErr instanceof Error ? searchErr.message : String(searchErr);
        if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
          searchQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;
        }
      }
    }

    if (citations.length > 0) {
      boardQuestions = boardQuestions.map((q) => ({
        ...q,
        sourceUrls: citations.slice(0, 3),
      }));
    }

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
      createdAt: insertedSession.created_at,
    };

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process study material.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
