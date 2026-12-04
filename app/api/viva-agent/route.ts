import { NextRequest, NextResponse } from "next/server";
import { Type, type Content, type FunctionDeclaration } from "@google/genai";
import {
  extractJsonFromText,
  generateContentResilient,
} from "@/lib/gemini";
import {
  fetchStudentProfile,
  isSupabaseConfigured,
  upsertMasteryRecord,
} from "@/lib/supabase";
import type {
  MasteryRecord,
  TeacherEmotion,
  VivaAgentResponse,
  VivaHistoryItem,
} from "@/types";

export const maxDuration = 60;

interface VivaModelJson {
  transcript?: string;
  replyUrdu: string;
  replyRomanUrdu?: string;
  replyEnglish: string;
  emotion?: string;
  questionNumber?: number;
  isRoundComplete?: boolean;
}

const VALID_EMOTIONS: TeacherEmotion[] = [
  "encouraging",
  "excited",
  "empathetic",
  "curious",
  "calm",
];

function normalizeEmotion(raw: unknown): TeacherEmotion {
  if (typeof raw === "string" && VALID_EMOTIONS.includes(raw as TeacherEmotion)) {
    return raw as TeacherEmotion;
  }
  return "encouraging";
}

const updateMasteryDeclaration: FunctionDeclaration = {
  name: "update_mastery_tracker",
  description:
    "Persist the student's conceptual mastery score (0-100), weak concepts needing revision, and concise Urdu/English revision notes into the student's database tracker.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      subject: {
        type: Type.STRING,
        description: "The academic subject name, e.g., Physics or Biology.",
      },
      topic_name: {
        type: Type.STRING,
        description: "The exact topic title currently being tested in the viva.",
      },
      mastery_score: {
        type: Type.NUMBER,
        description: "Updated mastery percentage from 0 to 100 based on student answers.",
      },
      weak_concepts: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "List of specific concepts the student struggled with or missed (empty array if strong mastery).",
      },
      revision_notes: {
        type: Type.STRING,
        description:
          "Concise exam-focused revision tip summarizing what to review next.",
      },
    },
    required: [
      "subject",
      "topic_name",
      "mastery_score",
      "weak_concepts",
      "revision_notes",
    ],
  },
};

function stripDataUrlPrefix(base64Input: string): string {
  const commaIdx = base64Input.indexOf(",");
  if (base64Input.startsWith("data:") && commaIdx !== -1) {
    return base64Input.slice(commaIdx + 1);
  }
  return base64Input;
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
      sessionId?: string;
      board?: string;
      grade?: string;
      subject?: string;
      topicTitle?: string;
      topicContext?: string;
      conversationHistory?: VivaHistoryItem[];
      audioBase64?: string;
      audioMimeType?: string;
      userText?: string;
    };

    const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
    let studentName =
      typeof body.studentName === "string" ? body.studentName.trim() : "";
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const topicTitle = typeof body.topicTitle === "string" ? body.topicTitle.trim() : "";
    const topicContext =
      typeof body.topicContext === "string" ? body.topicContext.trim() : "";
    const board =
      typeof body.board === "string" && body.board.trim()
        ? body.board.trim()
        : "General";
    const grade =
      typeof body.grade === "string" && body.grade.trim()
        ? body.grade.trim()
        : "University (BS / MS)";
    const history = Array.isArray(body.conversationHistory)
      ? body.conversationHistory
      : [];
    const audioBase64 =
      typeof body.audioBase64 === "string" ? stripDataUrlPrefix(body.audioBase64.trim()) : "";
    const audioMimeType =
      typeof body.audioMimeType === "string" ? body.audioMimeType.trim() : "audio/webm";
    const userText = typeof body.userText === "string" ? body.userText.trim() : "";

    if (!studentId || !subject || !topicTitle) {
      return NextResponse.json(
        { error: "studentId, subject, and topicTitle are required." },
        { status: 400 }
      );
    }

    if (!audioBase64 && !userText && history.length > 0) {
      return NextResponse.json(
        { error: "Provide either audioBase64 or userText to continue the viva." },
        { status: 400 }
      );
    }

    if (!studentName) {
      const profile = await fetchStudentProfile(studentId).catch(() => null);
      studentName = profile?.name?.trim() || "Student";
    }

    const systemInstruction = `You are "Aapka Teacher", a warm, encouraging male Pakistani AI study tutor ("استاد") conducting an oral Urdu viva for ${studentName} (Study Level: ${grade}, Focus: ${board}) on "${topicTitle}" (${subject}).
Topic reference context:
${topicContext || `${subject} - ${topicTitle}`}

Rules:
1. Always address the student warmly by their name "${studentName}" in Urdu (e.g., "السلام علیکم ${studentName}!", "ارے واہ ${studentName}، زبردست!", "کوئی بات نہیں ${studentName}، آرام سے سمجھتے ہیں...") using natural male teacher warmth and conversational Pakistani expressions.
2. Listen to ${studentName}'s spoken Urdu, Roman Urdu, or English audio (or text). If audio is provided, transcribe accurately what ${studentName} said into "transcript".
3. Evaluate conceptual accuracy concisely. Clarify mistakes gently in simple conversational Urdu and ask the next targeted viva question (max 3-4 questions per round).
4. Whenever ${studentName} demonstrates mastery OR reveals a weak concept, call update_mastery_tracker with subject="${subject}" and topic_name="${topicTitle}".
5. Keep "replyUrdu" crisp and natural (2 to 3 short conversational Urdu sentences) so Gemini generation and TTS audio start quickly.
6. Set "emotion" accurately based on the moment: "excited" for strong correct answers/praise, "empathetic" when gently correcting a mistake or confusion, "curious" when asking a probing question, "encouraging" for warm guidance, or "calm" for steady wrap-up.
7. ALWAYS return ONLY valid JSON in this exact format:
{
  "transcript": "Exact words the student spoke or wrote (empty string if starting round)",
  "replyUrdu": "Warm Urdu feedback addressing ${studentName} by name and next question in Urdu script",
  "replyRomanUrdu": "Matching Roman Urdu",
  "replyEnglish": "English translation/summary of your feedback and question",
  "emotion": "encouraging",
  "questionNumber": 1,
  "isRoundComplete": false
}`;

    const contents: Content[] = history.map((item) => ({
      role: item.role === "model" ? "model" : "user",
      parts: [{ text: item.text }],
    }));

    if (audioBase64) {
      contents.push({
        role: "user",
        parts: [
          {
            text: "Listen to the student's spoken viva answer in this audio, transcribe it, evaluate it, call update_mastery_tracker if appropriate, and respond in JSON.",
          },
          {
            inlineData: {
              data: audioBase64,
              mimeType: audioMimeType,
            },
          },
        ],
      });
    } else {
      const promptText =
        userText ||
        `Assalam-o-Alaikum! I am ready to start my oral Urdu viva on "${topicTitle}". Please greet me briefly in Urdu and ask Question 1.`;
      contents.push({
        role: "user",
        parts: [{ text: promptText }],
      });
    }

    let toolExecuted = false;
    let updatedMastery: MasteryRecord | null = null;

    let response = await generateContentResilient({
      preferFast: true,
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingBudget: 0 },
        maxOutputTokens: 500,
        tools: [{ functionDeclarations: [updateMasteryDeclaration] }],
      },
    });

    for (let step = 0; step < 3; step++) {
      const functionCalls = response.functionCalls;
      if (!functionCalls || functionCalls.length === 0) {
        break;
      }

      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) {
        contents.push(modelContent);
      }

      const functionResponseParts = [];

      for (const call of functionCalls) {
        if (call.name === "update_mastery_tracker") {
          const args = (call.args ?? {}) as Record<string, unknown>;
          const argSubject =
            typeof args.subject === "string" && args.subject.trim()
              ? args.subject.trim()
              : subject;
          const argTopic =
            typeof args.topic_name === "string" && args.topic_name.trim()
              ? args.topic_name.trim()
              : topicTitle;
          const argScore =
            typeof args.mastery_score === "number" ? args.mastery_score : 50;
          const argWeak = Array.isArray(args.weak_concepts)
            ? args.weak_concepts.filter((item): item is string => typeof item === "string")
            : [];
          const argNotes =
            typeof args.revision_notes === "string" ? args.revision_notes : "";

          updatedMastery = await upsertMasteryRecord({
            studentId,
            subject: argSubject,
            topicName: argTopic,
            masteryScore: argScore,
            weakConcepts: argWeak,
            revisionNotes: argNotes,
          });
          toolExecuted = true;

          functionResponseParts.push({
            functionResponse: {
              name: call.name,
              response: {
                status: "success",
                updatedMastery,
              },
            },
          });
        }
      }

      if (functionResponseParts.length === 0) {
        break;
      }

      contents.push({
        role: "user",
        parts: functionResponseParts,
      });

      response = await generateContentResilient({
        preferFast: true,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingBudget: 0 },
          maxOutputTokens: 500,
          tools: [{ functionDeclarations: [updateMasteryDeclaration] }],
        },
      });
    }

    const rawText = response.text ?? "";
    let parsed: VivaModelJson;

    try {
      parsed = extractJsonFromText<VivaModelJson>(rawText);
    } catch {
      parsed = {
        transcript: userText,
        replyUrdu: rawText || "شاباش! آئیے اگلا سوال دیکھتے ہیں۔",
        replyRomanUrdu: rawText || "Shabash! Aaiye agla sawal dekhte hain.",
        replyEnglish: rawText || "Well done! Let us continue to the next question.",
        questionNumber: Math.min(4, Math.floor(history.length / 2) + 1),
        isRoundComplete: false,
      };
    }

    const result: VivaAgentResponse = {
      transcript: parsed.transcript ?? userText,
      replyUrdu: parsed.replyUrdu,
      replyRomanUrdu: parsed.replyRomanUrdu ?? parsed.replyUrdu,
      replyEnglish: parsed.replyEnglish,
      emotion: normalizeEmotion(parsed.emotion),
      questionNumber:
        typeof parsed.questionNumber === "number"
          ? parsed.questionNumber
          : Math.min(4, Math.floor(history.length / 2) + 1),
      isRoundComplete: Boolean(parsed.isRoundComplete),
      toolExecuted,
      updatedMastery,
    };

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to run viva agent turn.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
