import {
  GoogleGenAI,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from "@google/genai";

export const GEMINI_MODEL = "gemini-3.5-flash-lite";

const STANDARD_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
  "gemini-flash-latest",
];

const FAST_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemini-2.5-flash-lite",
  "gemini-flash-lite-latest",
];

const thinkingUnsupportedModels = new Set<string>([
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
]);

const modelBusyUntil = new Map<string, number>();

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

function isInvalidArgumentError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("400") || message.includes("INVALID_ARGUMENT");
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
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("GEMINI_TIMEOUT") ||
    message.includes("fetch failed") ||
    message.includes("ECONNRESET") ||
    message.includes("ETIMEDOUT")
  );
}

function buildConfigForModel(
  config: GenerateContentParameters["config"],
  model: string,
  forceStripThinking = false
): GenerateContentParameters["config"] {
  if (!config || !config.thinkingConfig) {
    return config;
  }
  if (!forceStripThinking && !thinkingUnsupportedModels.has(model)) {
    return config;
  }
  const { thinkingConfig: _removed, ...withoutThinking } = config;
  return withoutThinking;
}

export async function generateContentResilient(
  params: Omit<GenerateContentParameters, "model"> & {
    model?: string;
    preferFast?: boolean;
    noRetryOnQuota?: boolean;
    timeoutMs?: number;
  }
): Promise<GenerateContentResponse> {
  const ai = getGeminiClient();
  const {
    model: explicitModel,
    preferFast,
    noRetryOnQuota,
    timeoutMs = 15000,
    ...rest
  } = params;

  const baseList = preferFast ? FAST_FALLBACK_MODELS : STANDARD_FALLBACK_MODELS;
  const cached = preferFast ? cachedFastModel : cachedStandardModel;
  const ordered = [
    ...(cached ? [cached] : []),
    ...(explicitModel ? [explicitModel] : []),
    ...baseList,
  ];
  const uniqueCandidates = Array.from(new Set(ordered));
  const now = Date.now();
  const healthyCandidates = uniqueCandidates.filter(
    (m) => (modelBusyUntil.get(m) ?? 0) <= now
  );
  const busyCandidates = uniqueCandidates.filter(
    (m) => (modelBusyUntil.get(m) ?? 0) > now
  );
  const candidates = [...healthyCandidates, ...busyCandidates];

  const runWithTimeout = (
    fn: () => Promise<GenerateContentResponse>
  ): Promise<GenerateContentResponse> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("GEMINI_TIMEOUT")), timeoutMs);
    });
    return Promise.race([fn(), timeout]).finally(() => {
      if (timer) {
        clearTimeout(timer);
      }
    });
  };

  const attemptModel = async (model: string): Promise<GenerateContentResponse> => {
    const preparedConfig = buildConfigForModel(rest.config, model);
    try {
      const response = await runWithTimeout(() =>
        ai.models.generateContent({
          ...rest,
          config: preparedConfig,
          model,
        })
      );
      modelBusyUntil.delete(model);
      if (preferFast) {
        cachedFastModel = model;
      } else {
        cachedStandardModel = model;
      }
      return response;
    } catch (firstErr) {
      if (
        preparedConfig?.thinkingConfig &&
        isInvalidArgumentError(firstErr)
      ) {
        thinkingUnsupportedModels.add(model);
        const retryResponse = await runWithTimeout(() =>
          ai.models.generateContent({
            ...rest,
            config: buildConfigForModel(rest.config, model, true),
            model,
          })
        );
        modelBusyUntil.delete(model);
        if (preferFast) {
          cachedFastModel = model;
        } else {
          cachedStandardModel = model;
        }
        return retryResponse;
      }
      throw firstErr;
    }
  };

  const formatGeminiError = (err: unknown): Error => {
    const raw = err instanceof Error ? err.message : String(err || "");
    if (/503|UNAVAILABLE|high demand/i.test(raw)) {
      return new Error(
        "The AI vision service is temporarily experiencing high demand. Please wait a few seconds and try again."
      );
    }
    if (/429|RESOURCE_EXHAUSTED/i.test(raw)) {
      return new Error(
        "AI rate limit reached right now. Please wait a moment and try again."
      );
    }
    if (/GEMINI_TIMEOUT/i.test(raw)) {
      return new Error(
        "The AI request took too long to respond. Please try again with a clearer photo."
      );
    }
    return err instanceof Error
      ? err
      : new Error("All Gemini models failed to generate content.");
  };

  let lastError: unknown;
  let sawTransientBusy = false;

  for (const model of candidates) {
    try {
      return await attemptModel(model);
    } catch (err) {
      lastError = err;
      if (preferFast && cachedFastModel === model) {
        cachedFastModel = null;
      } else if (!preferFast && cachedStandardModel === model) {
        cachedStandardModel = null;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isBusyError =
        msg.includes("503") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("GEMINI_TIMEOUT") ||
        msg.includes("fetch failed") ||
        msg.includes("ECONNRESET") ||
        msg.includes("ETIMEDOUT");
      if (isBusyError) {
        sawTransientBusy = true;
        modelBusyUntil.set(model, Date.now() + 45_000);
      }
      const isQuotaError = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
      const canFallbackOnToolsError =
        Boolean(rest.config?.tools) && isInvalidArgumentError(err);
      if (
        (noRetryOnQuota && isQuotaError) ||
        (!shouldFallbackModel(err) && !canFallbackOnToolsError)
      ) {
        throw formatGeminiError(err);
      }
    }
  }

  if (sawTransientBusy && !noRetryOnQuota) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    for (const model of uniqueCandidates.slice(0, 2)) {
      try {
        return await attemptModel(model);
      } catch (err) {
        lastError = err;
      }
    }
  }

  throw formatGeminiError(lastError);
}

function tryParseJsonCandidate<T>(candidate: string): T | null {
  try {
    return JSON.parse(candidate) as T;
  } catch {
    try {
      const sanitized = candidate
        .replace(/,\s*([}\]])/g, "$1")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2018\u2019]/g, "'");
      return JSON.parse(sanitized) as T;
    } catch {
      return null;
    }
  }
}

export function extractJsonFromText<T>(rawText: string): T {
  const trimmed = rawText.trim();

  const direct = tryParseJsonCandidate<T>(trimmed);
  if (direct !== null) {
    return direct;
  }

  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch && fencedMatch[1]) {
    const fencedParsed = tryParseJsonCandidate<T>(fencedMatch[1].trim());
    if (fencedParsed !== null) {
      return fencedParsed;
    }
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const objectParsed = tryParseJsonCandidate<T>(
      trimmed.slice(firstBrace, lastBrace + 1)
    );
    if (objectParsed !== null) {
      return objectParsed;
    }
  }

  const firstBracket = trimmed.indexOf("[");
  const lastBracket = trimmed.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    const arrayParsed = tryParseJsonCandidate<T>(
      trimmed.slice(firstBracket, lastBracket + 1)
    );
    if (arrayParsed !== null) {
      return arrayParsed;
    }
  }

  throw new Error("Unable to parse structured JSON from model output.");
}
