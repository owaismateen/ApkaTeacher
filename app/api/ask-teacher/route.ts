import { NextRequest, NextResponse } from "next/server";
import { Type, type Content } from "@google/genai";
import {
  extractJsonFromText,
  generateContentResilient,
} from "@/lib/gemini";
import { fetchStudentProfile } from "@/lib/supabase";
import type {
  AskTeacherMessage,
  AskTeacherResponse,
  TeacherEmotion,
} from "@/types";

export const maxDuration = 60;

interface AskModelPayload {
  transcript?: string;
  reply_urdu: string;
  reply_roman_urdu: string;
  reply_english: string;
  emotion?: string;
  source_label?: string;
  source_url?: string;
  follow_up_suggestions?: string[];
}

const VALID_EMOTIONS: TeacherEmotion[] = [
  "encouraging",
  "excited",
  "empathetic",
  "curious",
  "calm",
];

let askSearchCooldownUntil = 0;

function normalizeEmotion(raw: unknown): TeacherEmotion {
  if (typeof raw === "string" && VALID_EMOTIONS.includes(raw as TeacherEmotion)) {
    return raw as TeacherEmotion;
  }
  return "encouraging";
}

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

    const body = (await request.json()) as {
      studentId?: string;
      studentName?: string;
      studyLevel?: string;
      examFocus?: string;
      topicTitle?: string;
      subject?: string;
      topicContext?: string;
      conversationHistory?: AskTeacherMessage[];
      questionText?: string;
      audioBase64?: string;
      audioMimeType?: string;
    };

    const studentId =
      typeof body.studentId === "string" ? body.studentId.trim() : "";
    let studentName =
      typeof body.studentName === "string" ? body.studentName.trim() : "";
    const studyLevel =
      typeof body.studyLevel === "string" && body.studyLevel.trim()
        ? body.studyLevel.trim()
        : "Learner";
    const examFocus =
      typeof body.examFocus === "string" && body.examFocus.trim()
        ? body.examFocus.trim()
        : "General";
    const subject =
      typeof body.subject === "string" ? body.subject.trim() : "";
    const topicTitle =
      typeof body.topicTitle === "string" ? body.topicTitle.trim() : "";
    const topicContext =
      typeof body.topicContext === "string" ? body.topicContext.trim() : "";
    const history = Array.isArray(body.conversationHistory)
      ? body.conversationHistory
      : [];
    const questionText =
      typeof body.questionText === "string" ? body.questionText.trim() : "";
    const audioBase64 =
      typeof body.audioBase64 === "string"
        ? stripDataUrlPrefix(body.audioBase64.trim())
        : "";
    const audioMimeType =
      typeof body.audioMimeType === "string" && body.audioMimeType.trim()
        ? body.audioMimeType.trim()
        : "audio/webm";

    if (!subject || !topicTitle) {
      return NextResponse.json(
        { error: "subject and topicTitle are required." },
        { status: 400 }
      );
    }

    if (!questionText && !audioBase64) {
      return NextResponse.json(
        { error: "Provide either questionText or audioBase64." },
        { status: 400 }
      );
    }

    if (!studentName && studentId) {
      const profile = await fetchStudentProfile(studentId).catch(() => null);
      studentName = profile?.name?.trim() || "Student";
    }
    if (!studentName) {
      studentName = "Student";
    }

    const systemInstruction = `You are "Aapka Teacher", a warm, attentive male Pakistani AI tutor sitting right next to ${studentName} (${studyLevel} — ${examFocus}) helping them understand "${topicTitle}" (${subject}).
Active Study Context:
${topicContext.slice(0, 6000)}

Rules:
1. This is open Q&A — DO NOT quiz or grade the student. Answer their follow-up question clearly, patiently, and directly.
2. Address ${studentName} naturally by name when helpful, using warm conversational Pakistani Urdu phrasing (e.g., "اچھا سوال ہے ${studentName}!", "آسان الفاظ میں سمجھیں...", "دیکھیں ${studentName}...").
3. If audio is provided, transcribe what ${studentName} asked in Urdu or English into "transcript".
4. Give a clear, intuitive Urdu reply ("reply_urdu", 2 to 4 concise sentences suitable for TTS), matching "reply_roman_urdu", and a crisp "reply_english" explanation with relatable examples.
5. Set "emotion" accurately: "excited" for cool insights, "empathetic" when resolving confusion, "curious" for interesting deeper connections, "calm" for step-by-step clarity, or "encouraging" for warm guidance.
6. Set "source_label" (e.g. "Source: Active Lesson Notes - ${topicTitle}" or verified web domain if grounded) and 2 to 3 short "follow_up_suggestions" questions the student might ask next.
7. Return ONLY valid JSON matching the schema.`;

    const contents: Content[] = history.slice(-8).map((item) => ({
      role: item.role === "model" ? "model" : "user",
      parts: [{ text: item.text }],
    }));

    if (audioBase64) {
      contents.push({
        role: "user",
        parts: [
          {
            text: "Listen to the student's follow-up question in this audio, transcribe it, and answer warmly in JSON.",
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
      contents.push({
        role: "user",
        parts: [{ text: questionText }],
      });
    }

    const wantsExternalRef =
      /example|real[- ]life|resource|link|website|reference|video|latest|compare|application/i.test(
        questionText
      );

    let verifiedUrls = new Set<string>();
    let parsed: AskModelPayload | null = null;

    if (wantsExternalRef && Date.now() >= askSearchCooldownUntil && !audioBase64) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("ASK_SEARCH_TIMEOUT")), 5000)
        );
        const searchResponse = await Promise.race([
          generateContentResilient({
            preferFast: true,
            noRetryOnQuota: true,
            contents: [
              ...contents,
              {
                role: "user",
                parts: [
                  {
                    text: `Answer as JSON with keys: transcript, reply_urdu, reply_roman_urdu, reply_english, emotion, source_label, source_url, follow_up_suggestions. Only set source_url if present in search results.`,
                  },
                ],
              },
            ],
            config: {
              systemInstruction,
              thinkingConfig: { thinkingBudget: 0 },
              tools: [{ googleSearch: {} }],
            },
          }),
          timeoutPromise,
        ]);

        const chunks =
          searchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ??
          [];
        for (const chunk of chunks) {
          const uri = chunk.web?.uri?.trim();
          if (uri) {
            verifiedUrls.add(uri);
          }
        }

        if (searchResponse.text) {
          parsed = extractJsonFromText<AskModelPayload>(searchResponse.text);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
          askSearchCooldownUntil = Date.now() + 5 * 60 * 1000;
        }
        parsed = null;
      }
    }

    if (!parsed) {
      const response = await generateContentResilient({
        preferFast: true,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingBudget: 0 },
          maxOutputTokens: 900,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              reply_urdu: { type: Type.STRING },
              reply_roman_urdu: { type: Type.STRING },
              reply_english: { type: Type.STRING },
              emotion: { type: Type.STRING },
              source_label: { type: Type.STRING },
              follow_up_suggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "reply_urdu",
              "reply_roman_urdu",
              "reply_english",
              "emotion",
              "source_label",
              "follow_up_suggestions",
            ],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        throw new Error("Empty response from Aapka Teacher.");
      }
      parsed = extractJsonFromText<AskModelPayload>(rawText);
    }

    const safeUrl =
      typeof parsed.source_url === "string" &&
      verifiedUrls.has(parsed.source_url.trim())
        ? parsed.source_url.trim()
        : undefined;

    const result: AskTeacherResponse = {
      transcript: parsed.transcript ?? questionText,
      reply_urdu: parsed.reply_urdu,
      reply_roman_urdu: parsed.reply_roman_urdu || parsed.reply_urdu,
      reply_english: parsed.reply_english,
      emotion: normalizeEmotion(parsed.emotion),
      source_label:
        parsed.source_label || `Source: Active Lesson Notes - ${topicTitle}`,
      source_url: safeUrl,
      follow_up_suggestions: Array.isArray(parsed.follow_up_suggestions)
        ? parsed.follow_up_suggestions.slice(0, 3)
        : [],
    };

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to ask teacher.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
