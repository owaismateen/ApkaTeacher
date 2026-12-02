import { NextRequest, NextResponse } from "next/server";

async function synthesizeWithGoogleTts(
  apiKey: string,
  text: string,
  voice: { languageCode: string; name?: string; ssmlGender: "MALE" }
): Promise<string | null> {
  const response = await fetch(
    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { text },
        voice,
        audioConfig: {
          audioEncoding: "MP3",
          speakingRate: 1.02,
        },
      }),
    }
  );

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as { audioContent?: string };
  return data.audioContent ?? null;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { text?: string; lang?: string };
    const text = typeof body.text === "string" ? body.text.trim() : "";

    if (!text) {
      return NextResponse.json(
        { error: "text is required for speech synthesis." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GOOGLE_CLOUD_TTS_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ fallback: true });
    }

    const requestedLang = body.lang === "en" ? "en-US" : "ur-IN";
    const preferredVoiceName =
      requestedLang === "en-US" ? "en-US-Wavenet-D" : "ur-IN-Wavenet-B";
    const clippedText = text.slice(0, 4500);

    let audioContent = await synthesizeWithGoogleTts(apiKey, clippedText, {
      languageCode: requestedLang,
      name: preferredVoiceName,
      ssmlGender: "MALE",
    });

    if (!audioContent) {
      audioContent = await synthesizeWithGoogleTts(apiKey, clippedText, {
        languageCode: requestedLang,
        ssmlGender: "MALE",
      });
    }

    if (!audioContent) {
      return NextResponse.json({ fallback: true });
    }

    return NextResponse.json({
      fallback: false,
      audioBase64: audioContent,
      mimeType: "audio/mpeg",
    });
  } catch {
    return NextResponse.json({ fallback: true });
  }
}
