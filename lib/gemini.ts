import {
  GoogleGenAI,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from "@google/genai";

export const GEMINI_MODEL = "gemini-2.5-flash";

const STANDARD_FALLBACK_MODELS = [
  GEMINI_MODEL,
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
];

const FAST_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3-flash-preview",
  "gemini-3.8-flash",
  GEMINI_MODEL,
];

let cachedAi: GoogleGenAI | null = null;
let cachedStandardModel: string | null = null;
let cachedFastModel: string | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (cachedAi) {
    return cachedAi;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not configured.");
  }

  cachedAi = new GoogleGenAI({ apiKey });
  return cachedAi;
}

function shouldFallbackModel(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("404") ||
    message.includes("NOT_FOUND") ||
    message.includes("no longer available") ||
    message.includes("503") ||
    message.includes("UNAVAILABLE") ||
    message.includes("429") ||
    message.includes("RESOURCE_EXHAUSTED")
  );
}

export async function generateContentResilient(
  params: Omit<GenerateContentParameters, "model"> & {
    model?: string;
    preferFast?: boolean;
    noRetryOnQuota?: boolean;
  }
): Promise<GenerateContentResponse> {
  const ai = getGeminiClient();
  const { model: explicitModel, preferFast, noRetryOnQuota, ...rest } = params;

  const baseList = preferFast ? FAST_FALLBACK_MODELS : STANDARD_FALLBACK_MODELS;
  const cached = preferFast ? cachedFastModel : cachedStandardModel;
  const ordered = [
    ...(cached ? [cached] : []),
    ...(explicitModel ? [explicitModel] : []),
    ...baseList,
  ];
  const candidates = Array.from(new Set(ordered));

  let lastError: unknown;

  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        ...rest,
        model,
      });
      if (preferFast) {
        cachedFastModel = model;
      } else {
        cachedStandardModel = model;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (preferFast && cachedFastModel === model) {
        cachedFastModel = null;
      } else if (!preferFast && cachedStandardModel === model) {
        cachedStandardModel = null;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isQuotaError = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
      if ((noRetryOnQuota && isQuotaError) || !shouldFallbackModel(err)) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All Gemini models failed to generate content.");
}

export function extractJsonFromText<T>(rawText: string): T {
  const trimmed = rawText.trim();

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fencedMatch && fencedMatch[1]) {
      return JSON.parse(fencedMatch[1].trim()) as T;
    }

    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
    }

    const firstBracket = trimmed.indexOf("[");
    const lastBracket = trimmed.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(trimmed.slice(firstBracket, lastBracket + 1)) as T;
    }

    throw new Error("Unable to parse structured JSON from model output.");
  }
}
