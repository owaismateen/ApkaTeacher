import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import {
  extractJsonFromText,
  generateContentResilient,
} from "@/lib/gemini";
import { SAMPLE_MISTAKE_PRESETS, type SampleMistakeKey } from "@/lib/samplePages";
import {
  insertStudySessionRecord,
  isSupabaseConfigured,
  upsertMasteryRecord,
} from "@/lib/supabase";
import type {
  BoardQuestion,
  CheckWorkResult,
  MasteryRecord,
  WorkMistake,
  WorkVerdict,
} from "@/types";

export const maxDuration = 60;

interface ModelCheckWorkPayload {
  subject: string;
  topic_title: string;
  verdict: string;
  accuracy_score: number;
  what_you_did_right: string[];
  mistakes_found: WorkMistake[];
  summary_urdu: string;
  summary_roman_urdu: string;
  summary_english: string;
  weak_concepts: string[];
  quick_revision_tip: string;
}

function stripDataUrlPrefix(base64Input: string): string {
  const commaIdx = base64Input.indexOf(",");
  if (base64Input.startsWith("data:") && commaIdx !== -1) {
    return base64Input.slice(commaIdx + 1);
  }
  return base64Input;
}

function normalizeVerdict(raw: string | undefined, score: number): WorkVerdict {
  if (raw === "correct" || raw === "partially_correct" || raw === "needs_fix") {
    return raw;
  }
  if (score >= 85) {
    return "correct";
  }
  if (score >= 45) {
    return "partially_correct";
  }
  return "needs_fix";
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      studentId?: string;
      studentName?: string;
      studyLevel?: string;
      examFocus?: string;
      grade?: string;
      board?: string;
      fileBase64?: string;
      imageBase64?: string;
      mimeType?: string;
      solutionText?: string;
      problemStatement?: string;
      sampleKey?: string;
      extractedText?: string;
      fileName?: string;
      documentType?: string;
    };

    const studentId =
      typeof body.studentId === "string" ? body.studentId.trim() : "";
    const studentName =
      typeof body.studentName === "string" ? body.studentName.trim() : "";
    const studyLevel =
      typeof body.studyLevel === "string" && body.studyLevel.trim()
        ? body.studyLevel.trim()
        : typeof body.grade === "string" && body.grade.trim()
          ? body.grade.trim()
          : "University (BS / MS)";
    const examFocus =
      typeof body.examFocus === "string" && body.examFocus.trim()
        ? body.examFocus.trim()
        : typeof body.board === "string" && body.board.trim()
          ? body.board.trim()
          : "General";

    const rawFileBase64 =
      typeof body.fileBase64 === "string" && body.fileBase64.trim()
        ? body.fileBase64.trim()
        : typeof body.imageBase64 === "string"
          ? body.imageBase64.trim()
          : "";
    const fileBase64 = rawFileBase64 ? stripDataUrlPrefix(rawFileBase64) : "";
    const mimeType =
      typeof body.mimeType === "string" && body.mimeType.trim()
        ? body.mimeType.trim()
        : "image/jpeg";

    const samplePreset =
      typeof body.sampleKey === "string" &&
      body.sampleKey in SAMPLE_MISTAKE_PRESETS
        ? SAMPLE_MISTAKE_PRESETS[body.sampleKey as SampleMistakeKey]
        : null;

    const extractedText =
      typeof body.extractedText === "string"
        ? body.extractedText.trim().slice(0, 45000)
        : "";
    const fileName =
      typeof body.fileName === "string" ? body.fileName.trim() : "";
    const documentType =
      typeof body.documentType === "string" ? body.documentType.trim() : "";

    const solutionText =
      typeof body.solutionText === "string" && body.solutionText.trim()
        ? body.solutionText.trim()
        : samplePreset?.solutionText ?? "";
    const problemStatement =
      typeof body.problemStatement === "string" && body.problemStatement.trim()
        ? body.problemStatement.trim()
        : samplePreset?.problemStatement ?? "";

    if (!fileBase64 && !solutionText && !extractedText) {
      return NextResponse.json(
        {
          error:
            "Provide an image/PDF (fileBase64), extractedText, or paste your solution/code (solutionText) to check your work.",
        },
        { status: 400 }
      );
    }

    const nameInstruction = studentName
      ? `Address the learner warmly by their name "${studentName}" in summary_urdu.`
      : "";

    const docBlock = extractedText
      ? `Uploaded Study Work (${fileName || "Document"}${documentType ? ` • ${documentType}` : ""}):\n"""\n${extractedText}\n"""\n`
      : "";

    const prompt = `You are "Aapka Teacher", a warm, encouraging male Pakistani AI tutor grading and diagnosing a learner's actual attempt (${studyLevel} — ${examFocus}). ${nameInstruction}
Inspect the learner's submitted work step-by-step or line-by-line rather than just dumping the final answer.
${problemStatement ? `Problem / Question Statement:\n${problemStatement}\n` : ""}
${solutionText ? `Learner's Written Solution / Code:\n${solutionText}\n` : ""}
${docBlock}${fileBase64 ? `Also inspect the attached ${mimeType === "application/pdf" ? "PDF document" : "handwritten/diagram image"} carefully.` : ""}

Return strict JSON with:
1) subject and exact topic_title.
2) verdict: strictly one of "correct", "partially_correct", or "needs_fix".
3) accuracy_score: integer 0 to 100 reflecting how accurate the learner's attempt is.
4) what_you_did_right: 1 to 4 specific valid steps or good instincts the learner showed.
5) mistakes_found: array of exact mistakes (empty array if verdict is "correct"). Each item must include:
   - step_or_line (e.g. "Step 2" or "Line 4: while (low < high)")
   - student_wrote (exact snippet or expression the student wrote)
   - why_it_is_wrong_urdu (clear conversational Urdu in Urdu script explaining why it fails)
   - why_it_is_wrong_english (concise technical/conceptual reason in English)
   - guided_hint_urdu (gentle Urdu hint guiding the student to fix it without immediately spoiling it)
   - corrected_step (exact corrected line, equation, or circuit/reasoning step)
6) summary_urdu: 2 to 4 warm, conversational sentences in Urdu script suitable for Google Cloud TTS playback.
7) summary_roman_urdu: Matching Roman Urdu summary.
8) summary_english: Concise English diagnostic summary.
9) weak_concepts: up to 3 specific misconception tags (max 3 items, e.g. ["Chain Rule Omission", "Quadratic Sign Error"]).
10) quick_revision_tip: 1 concise actionable revision rule.`;

    const contents = fileBase64
      ? [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inlineData: {
                  data: fileBase64,
                  mimeType,
                },
              },
            ],
          },
        ]
      : prompt;

    const aiResponse = await generateContentResilient({
      preferFast: true,
      contents,
      config: {
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subject: { type: Type.STRING },
            topic_title: { type: Type.STRING },
            verdict: { type: Type.STRING },
            accuracy_score: { type: Type.NUMBER },
            what_you_did_right: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            mistakes_found: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  step_or_line: { type: Type.STRING },
                  student_wrote: { type: Type.STRING },
                  why_it_is_wrong_urdu: { type: Type.STRING },
                  why_it_is_wrong_english: { type: Type.STRING },
                  guided_hint_urdu: { type: Type.STRING },
                  corrected_step: { type: Type.STRING },
                },
                required: [
                  "step_or_line",
                  "student_wrote",
                  "why_it_is_wrong_urdu",
                  "why_it_is_wrong_english",
                  "guided_hint_urdu",
                  "corrected_step",
                ],
              },
            },
            summary_urdu: { type: Type.STRING },
            summary_roman_urdu: { type: Type.STRING },
            summary_english: { type: Type.STRING },
            weak_concepts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            quick_revision_tip: { type: Type.STRING },
          },
          required: [
            "subject",
            "topic_title",
            "verdict",
            "accuracy_score",
            "what_you_did_right",
            "mistakes_found",
            "summary_urdu",
            "summary_roman_urdu",
            "summary_english",
            "weak_concepts",
            "quick_revision_tip",
          ],
        },
      },
    });

    const rawText = aiResponse.text;
    if (!rawText) {
      throw new Error("Gemini returned an empty diagnostic response.");
    }

    const parsed = extractJsonFromText<ModelCheckWorkPayload>(rawText);
    const clampedScore = Math.max(
      0,
      Math.min(100, Math.round(Number(parsed.accuracy_score) || 0))
    );
    const verdict = normalizeVerdict(parsed.verdict, clampedScore);
    const weakConcepts = Array.isArray(parsed.weak_concepts)
      ? parsed.weak_concepts
          .map((c) => (typeof c === "string" ? c.trim() : ""))
          .filter(Boolean)
          .slice(0, 3)
      : [];
    const mistakes = Array.isArray(parsed.mistakes_found)
      ? parsed.mistakes_found
      : [];

    let dbUpdated = false;
    let sessionId: string | undefined;
    let updatedMastery: MasteryRecord | null = null;

    if (studentId && isSupabaseConfigured()) {
      const reviewQuestions: BoardQuestion[] = mistakes.map((m) => ({
        type: "short",
        marks: 3,
        question: `Fix ${m.step_or_line}: ${m.student_wrote}`,
        questionUrdu: m.why_it_is_wrong_urdu,
        answer: m.corrected_step,
        boardReference: `Checked Work • ${studyLevel}`,
      }));

      const [masteryRes, sessionRes] = await Promise.all([
        upsertMasteryRecord({
          studentId,
          subject: parsed.subject,
          topicName: parsed.topic_title,
          masteryScore: clampedScore,
          weakConcepts,
          revisionNotes: parsed.quick_revision_tip,
          mergeWeakConcepts: true,
        }),
        insertStudySessionRecord({
          studentId,
          subject: parsed.subject,
          topicTitle: parsed.topic_title,
          explanationUrdu: parsed.summary_urdu,
          explanationEnglish: parsed.summary_english,
          boardQuestions: reviewQuestions,
        }),
      ]);

      updatedMastery = masteryRes;
      sessionId = sessionRes.id;
      dbUpdated = true;
    }

    const responsePayload: CheckWorkResult = {
      sessionId,
      subject: parsed.subject,
      topic_title: parsed.topic_title,
      verdict,
      accuracy_score: clampedScore,
      what_you_did_right: Array.isArray(parsed.what_you_did_right)
        ? parsed.what_you_did_right
        : [],
      mistakes_found: mistakes,
      summary_urdu: parsed.summary_urdu,
      summary_roman_urdu: parsed.summary_roman_urdu,
      summary_english: parsed.summary_english,
      weak_concepts: weakConcepts,
      quick_revision_tip: parsed.quick_revision_tip,
      dbUpdated,
      updatedMastery,
    };

    return NextResponse.json(responsePayload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to check submitted work.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
