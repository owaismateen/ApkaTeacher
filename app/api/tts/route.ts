import { NextRequest, NextResponse } from "next/server";
import { getGeminiClient } from "@/lib/gemini";
import type { TeacherEmotion } from "@/types";

export const maxDuration = 60;

let cloudTtsCooldownUntil = 0;

const GEMINI_TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
  "gemini-3.1-flash-tts-preview",
  "gemini-2.5-flash-preview-tts",
];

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

function getProsodyForEmotion(
  emotion: TeacherEmotion,
  speedMultiplier: number
): { rate: string; pitch: string; numericRate: number; deliveryCue: string } {
  const presets: Record<
    TeacherEmotion,
    { baseRate: number; pitch: string; deliveryCue: string }
  > = {
    excited: {
      baseRate: 1.05,
      pitch: "+1.5st",
      deliveryCue: "bright, enthusiastic, praising tone",
    },
    encouraging: {
      baseRate: 1.0,
      pitch: "+0.8st",
      deliveryCue: "warm, supportive, confident teacher tone",
    },
    empathetic: {
      baseRate: 0.92,
      pitch: "-1.2st",
      deliveryCue: "gentle, patient, comforting and slower pace",
    },
    curious: {
      baseRate: 0.98,
      pitch: "+0.5st",
      deliveryCue: "engaging, inquisitive tone with natural rising inflection",
    },
    calm: {
      baseRate: 0.96,
      pitch: "0st",
      deliveryCue: "calm, steady, crystal-clear lecture recap tone",
    },
  };

  const preset = presets[emotion];
  const combinedRate = Math.max(
    0.65,
    Math.min(1.45, preset.baseRate * speedMultiplier)
  );
  const percentRate = `${Math.round(combinedRate * 100)}%`;

  return {
    rate: percentRate,
    pitch: preset.pitch,
    numericRate: Number(combinedRate.toFixed(2)),
    deliveryCue: preset.deliveryCue,
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildSsml(
  text: string,
  emotion: TeacherEmotion,
  speedMultiplier: number
): string {
  const { rate, pitch } = getProsodyForEmotion(emotion, speedMultiplier);
  const segments = text
    .split(/(?<=[۔.!?؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const body =
    segments.length > 1
      ? segments.map((s) => escapeXml(s)).join('<break time="300ms"/> ')
      : escapeXml(text);

  return `<speak><prosody rate="${rate}" pitch="${pitch}">${body}</prosody></speak>`;
}

function pcmL16ToWavBase64(pcmBase64: string, sampleRate = 24000): string {
  const pcmBuffer = Buffer.from(pcmBase64, "base64");
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]).toString("base64");
}

async function synthesizeWithGoogleTts(
  apiKey: string,
  input: { text?: string; ssml?: string },
  voice: { languageCode: string; name?: string; ssmlGender: "MALE" },
  speakingRate: number
): Promise<{ audioContent: string | null; status: number }> {
  try {
    const response = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          input,
          voice,
          audioConfig: {
            audioEncoding: "MP3",
            speakingRate,
          },
        }),
      }
    );

    if (!response.ok) {
      return { audioContent: null, status: response.status };
    }

    const data = (await response.json()) as { audioContent?: string };
    return { audioContent: data.audioContent ?? null, status: response.status };
  } catch {
    return { audioContent: null, status: 504 };
  }
}

function sanitizeTtsInput(raw: string): string {
  return raw
    .replace(
      /^Read the following (?:Pakistani Urdu lesson|English) text aloud[\s\S]*?:\s*/i,
      ""
    )
    .trim();
}

async function synthesizeWithGeminiTts(
  text: string,
  _lang: string,
  _emotion: TeacherEmotion,
  _speedMultiplier: number
): Promise<{ audioBase64: string; mimeType: string } | null> {
  if (!process.env.GEMINI_API_KEY) {
    return null;
  }

  const ai = getGeminiClient();
  const cleanText = sanitizeTtsInput(text);
  if (!cleanText) {
    return null;
  }

  for (const model of GEMINI_TTS_MODELS) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("TTS_TIMEOUT")), 8000);
      });
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents: cleanText,
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: "Charon",
                },
              },
            },
          },
        }),
        timeout,
      ]);

      const part = response.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data
      );
      const inlineData = part?.inlineData;
      if (!inlineData?.data || !inlineData.data.trim()) {
        continue;
      }

      const rawMime = inlineData.mimeType || "audio/wav";
      if (
        rawMime.toLowerCase().includes("l16") ||
        rawMime.toLowerCase().includes("pcm")
      ) {
        const rateMatch = rawMime.match(/rate=(\d+)/i);
        const rate = rateMatch ? Number(rateMatch[1]) : 24000;
        return {
          audioBase64: pcmL16ToWavBase64(inlineData.data, rate),
          mimeType: "audio/wav",
        };
      }

      return {
        audioBase64: inlineData.data,
        mimeType: rawMime,
      };
    } catch {
      continue;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  return null;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      text?: string;
      lang?: string;
      emotion?: string;
      speed?: number;
    };
    const rawText = typeof body.text === "string" ? body.text.trim() : "";
    const text = sanitizeTtsInput(rawText);

    if (!text) {
      return NextResponse.json(
        { error: "text is required for speech synthesis." },
        { status: 400 }
      );
    }

    const lang = body.lang === "en" ? "en" : "ur";
    const emotion = normalizeEmotion(body.emotion);
    const speedMultiplier =
      typeof body.speed === "number" && body.speed >= 0.7 && body.speed <= 1.5
        ? body.speed
        : 1;
    const clippedText = text.slice(0, 3500);
    const { numericRate } = getProsodyForEmotion(emotion, speedMultiplier);
    const cloudKey = process.env.GOOGLE_CLOUD_TTS_API_KEY;

    if (cloudKey && Date.now() >= cloudTtsCooldownUntil) {
      const requestedLang = lang === "en" ? "en-US" : "ur-IN";
      const preferredVoiceName =
        requestedLang === "en-US" ? "en-US-Standard-D" : "ur-IN-Standard-B";
      const ssml = buildSsml(clippedText, emotion, speedMultiplier);

      let cloudResult = await synthesizeWithGoogleTts(
        cloudKey,
        { ssml },
        {
          languageCode: requestedLang,
          name: preferredVoiceName,
          ssmlGender: "MALE",
        },
        1.0
      );

      if (!cloudResult.audioContent && cloudResult.status === 400) {
        cloudResult = await synthesizeWithGoogleTts(
          cloudKey,
          { text: clippedText },
          {
            languageCode: requestedLang,
            name: preferredVoiceName,
            ssmlGender: "MALE",
          },
          numericRate
        );
      }

      if (cloudResult.status === 403 || cloudResult.status === 401) {
        cloudTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
      }

      if (cloudResult.audioContent && cloudResult.audioContent.trim()) {
        return NextResponse.json({
          fallback: false,
          audioBase64: cloudResult.audioContent,
          mimeType: "audio/mpeg",
          speedApplied: true,
        });
      }
    }

    const geminiAudio = await synthesizeWithGeminiTts(
      clippedText,
      lang,
      emotion,
      speedMultiplier
    );
    if (geminiAudio && geminiAudio.audioBase64.trim()) {
      return NextResponse.json({
        fallback: false,
        audioBase64: geminiAudio.audioBase64,
        mimeType: geminiAudio.mimeType,
        speedApplied: false,
      });
    }

    return NextResponse.json({ fallback: true });
  } catch {
    return NextResponse.json({ fallback: true });
  }
}
