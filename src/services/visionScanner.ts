import type { DrinkIngredient } from '../db/seedDrinks';

export type ScanConfidence = 'high' | 'medium' | 'low';

export type VisionErrorCode =
  | 'BAD_REQUEST'
  | 'INVALID_KEY'
  | 'RATE_LIMITED'
  | 'SERVICE_BUSY'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'SAFETY_BLOCKED'
  | 'TRUNCATED'
  | 'PARSE_ERROR';

export class VisionScanError extends Error {
  public readonly code: VisionErrorCode;
  public readonly status?: number;

  constructor(code: VisionErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'VisionScanError';
    this.code = code;
    this.status = status;
  }
}

export interface VisionScanResult {
  drinkName: string;
  isAlcoholic: boolean;
  ingredients: DrinkIngredient[];
  confidence: ScanConfidence;
  confidenceNote: string;
  isDemo: boolean;
  modelUsed: string;
}

export interface VisionScanOptions {
  base64Jpeg: string;
  apiKey: string | null;
  model?: string;
}

export interface ApiKeyTestResult {
  ok: boolean;
  model: string;
  status?: number;
  code?: VisionErrorCode;
  message: string;
}

export const DEFAULT_MODEL_FALLBACK = 'gemini-3.5-flash-lite';
export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const SCAN_TIMEOUT_MS = 25_000;
const PING_TIMEOUT_MS = 15_000;

/**
 * Concise extraction instructions without duplicating the raw JSON schema
 * (structured output is enforced strictly via generationConfig.responseSchema).
 */
const GEMINI_SCAN_PROMPT = `Identify all visible alcoholic beverages, bottle or can labels, printed ABV% text, printed container volumes (ml, fl oz, cl, L), cocktails, and mixers or ingredients in this photo.
Rules:
1. Convert printed cl, oz, or L sizes to milliliters (e.g., 33 cl = 330 ml, 12 fl oz = 355 ml, 1 UK pint = 568 ml, 1 US pint = 473 ml).
2. If a bottle is photographed next to a glass or mixer, estimate a realistic single-serving pour rather than the entire 750 ml bottle, and mention that choice in confidenceNote.
3. Put ONLY non-alcohol calories (sugar, carbs, soda, tonic, juice, liqueur sugars, beer carbs) in mixerCalories. Do NOT include ethanol calories because the app calculates alcohol calories locally.
4. Set abvPercent to the printed ABV% if readable, otherwise a typical default for that beverage (0 for non-alcoholic mixers, clamped between 0 and 96).
5. If the image is too blurry, dark, or contains no recognizable drink or bottle, set confidence to "low", return an empty ingredients array, and explain what needs to be retaken in confidenceNote.`;

/**
 * OpenAPI-style structured schema compatible with gemini-3.5-flash-lite.
 */
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    drinkName: {
      type: 'STRING',
      description: 'Descriptive name of the drink, cocktail, or bottle.',
    },
    isAlcoholic: {
      type: 'BOOLEAN',
      description: 'True if the drink contains alcohol.',
    },
    ingredients: {
      type: 'ARRAY',
      description: 'Detected alcoholic and non-alcoholic ingredients for a single serving.',
      items: {
        type: 'OBJECT',
        properties: {
          name: {
            type: 'STRING',
            description: 'Ingredient name, e.g. Whiskey, Cola, Lager.',
          },
          estimatedVolumeMl: {
            type: 'NUMBER',
            description: 'Estimated serving or container volume in milliliters (ml).',
          },
          abvPercent: {
            type: 'NUMBER',
            description: 'Alcohol by volume percentage from 0 to 96.',
          },
          mixerCalories: {
            type: 'NUMBER',
            description: 'Non-alcohol kcal only (carbs/sugar/mixers). Exclude ethanol kcal.',
          },
        },
        required: ['name', 'estimatedVolumeMl', 'abvPercent', 'mixerCalories'],
      },
    },
    confidence: {
      type: 'STRING',
      enum: ['high', 'medium', 'low'],
    },
    confidenceNote: {
      type: 'STRING',
      description: 'Short note flagging anything estimated, obscured, blurry, or single-pour assumptions.',
    },
  },
  required: ['drinkName', 'isAlcoholic', 'ingredients', 'confidence', 'confidenceNote'],
} as const;

const DEMO_SCANS: Array<Omit<VisionScanResult, 'isDemo' | 'modelUsed'>> = [
  {
    drinkName: 'Whiskey & Coke',
    isAlcoholic: true,
    ingredients: [
      { name: 'Blended Whiskey', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
      { name: 'Cola Mixer', estimatedVolumeMl: 150, abvPercent: 0, mixerCalories: 63 },
    ],
    confidence: 'medium',
    confidenceNote: 'Sample demo estimate. Confirm pour volume, ABV%, and mixer calories before logging.',
  },
  {
    drinkName: 'Craft Hazy IPA',
    isAlcoholic: true,
    ingredients: [
      { name: 'Hazy IPA Can', estimatedVolumeMl: 440, abvPercent: 6.5, mixerCalories: 84 },
    ],
    confidence: 'high',
    confidenceNote: 'Sample demo estimate for a 440 ml craft IPA can. Adjust values below if needed.',
  },
  {
    drinkName: 'Gin & Tonic',
    isAlcoholic: true,
    ingredients: [
      { name: 'London Dry Gin', estimatedVolumeMl: 50, abvPercent: 40, mixerCalories: 0 },
      { name: 'Tonic Water', estimatedVolumeMl: 150, abvPercent: 0, mixerCalories: 51 },
    ],
    confidence: 'medium',
    confidenceNote: 'Sample demo estimate. Verify tonic brand and gin pour size before saving.',
  },
];

let demoCounter = 0;

function sanitizeModel(raw?: string): string {
  const cleaned = (raw ?? '').trim().replace(/^models\//i, '');
  return cleaned.length > 0 ? cleaned : DEFAULT_MODEL_FALLBACK;
}

function stripBase64Prefix(raw: string): string {
  return raw.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
}

function redactSecret(text: string, secret: string): string {
  if (!secret || !text) return text;
  return text.split(secret).join('[REDACTED]');
}

function mapHttpError(status: number, model: string): VisionScanError {
  if (status === 400) {
    return new VisionScanError(
      'BAD_REQUEST',
      `Invalid request or incompatible model "${model}". Check your Gemini model ID in Settings.`,
      400
    );
  }
  if (status === 401 || status === 403) {
    return new VisionScanError(
      'INVALID_KEY',
      'Invalid or restricted Gemini API key. Check your key in Settings.',
      status
    );
  }
  if (status === 429) {
    return new VisionScanError(
      'RATE_LIMITED',
      'Rate limit or free-tier quota exceeded. Wait briefly and retry.',
      429
    );
  }
  if (status === 503 || status >= 500) {
    return new VisionScanError(
      'SERVICE_BUSY',
      'Gemini service is temporarily busy. Retry shortly or enter the drink manually.',
      status
    );
  }
  return new VisionScanError(
    'NETWORK',
    `Gemini request failed (HTTP ${status}). Retry or enter manually.`,
    status
  );
}

/**
 * Defensively validates and clamps a parsed Gemini structured JSON payload.
 * Preserves an empty ingredients array when the image is unreadable so the UI
 * asks the user to retake or add ingredients manually.
 */
export function validateGeminiPayload(parsed: unknown): {
  drinkName: string;
  isAlcoholic: boolean;
  ingredients: DrinkIngredient[];
  confidence: ScanConfidence;
  confidenceNote: string;
} {
  if (!parsed || typeof parsed !== 'object') {
    throw new VisionScanError(
      'PARSE_ERROR',
      'Gemini returned an unexpected response format. Retry or enter manually.'
    );
  }

  const obj = parsed as Record<string, unknown>;
  const drinkName =
    typeof obj.drinkName === 'string' && obj.drinkName.trim().length > 0
      ? obj.drinkName.trim()
      : 'Scanned Drink';

  const rawIngredients = Array.isArray(obj.ingredients) ? obj.ingredients : [];
  const ingredients: DrinkIngredient[] = [];

  for (const item of rawIngredients) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name =
      typeof rec.name === 'string' && rec.name.trim().length > 0
        ? rec.name.trim()
        : 'Ingredient';

    const rawVol = Number(rec.estimatedVolumeMl);
    const rawAbv = Number(rec.abvPercent);
    const rawMixer = Number(rec.mixerCalories);

    if (!Number.isFinite(rawVol) || rawVol < 0) continue;

    const estimatedVolumeMl = Math.round(rawVol * 10) / 10;
    const abvPercent = Number.isFinite(rawAbv)
      ? Math.max(0, Math.min(96, Math.round(rawAbv * 10) / 10))
      : 0;
    const mixerCalories =
      Number.isFinite(rawMixer) && rawMixer >= 0
        ? Math.round(rawMixer * 10) / 10
        : 0;

    ingredients.push({
      name,
      estimatedVolumeMl,
      abvPercent,
      mixerCalories,
    });
  }

  const confRaw = typeof obj.confidence === 'string' ? obj.confidence.toLowerCase() : '';
  const confidence: ScanConfidence =
    confRaw === 'high' || confRaw === 'medium' || confRaw === 'low'
      ? confRaw
      : ingredients.length > 0
        ? 'medium'
        : 'low';

  const isAlcoholic =
    typeof obj.isAlcoholic === 'boolean'
      ? obj.isAlcoholic
      : ingredients.some((i) => i.abvPercent > 0);

  const confidenceNote =
    typeof obj.confidenceNote === 'string' && obj.confidenceNote.trim().length > 0
      ? obj.confidenceNote.trim()
      : ingredients.length === 0
        ? 'No drink or label was clearly detected. Try retaking with better lighting or add ingredients manually.'
        : 'Verify estimated pour sizes and ABV% before logging.';

  return {
    drinkName,
    isAlcoholic,
    ingredients,
    confidence,
    confidenceNote,
  };
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: Array<{
        text?: string;
        thought?: boolean;
      }>;
    };
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
}

/**
 * Extracts and parses JSON text from a Gemini generateContent response,
 * handling safety blocks and MAX_TOKENS truncation gracefully.
 */
export function parseGeminiResponse(data: GeminiGenerateContentResponse): {
  drinkName: string;
  isAlcoholic: boolean;
  ingredients: DrinkIngredient[];
  confidence: ScanConfidence;
  confidenceNote: string;
} {
  if (data.promptFeedback?.blockReason) {
    throw new VisionScanError(
      'SAFETY_BLOCKED',
      'The image was blocked by Gemini safety filters. Try another photo or enter manually.'
    );
  }

  const candidate = data.candidates?.[0];
  if (!candidate) {
    throw new VisionScanError(
      'PARSE_ERROR',
      'Gemini returned no candidates for this image. Retry or enter manually.'
    );
  }

  const finishReason = candidate.finishReason;
  if (
    finishReason === 'SAFETY' ||
    finishReason === 'RECITATION' ||
    finishReason === 'PROHIBITED_CONTENT' ||
    finishReason === 'BLOCKLIST'
  ) {
    throw new VisionScanError(
      'SAFETY_BLOCKED',
      'Scan stopped due to content safety filters. Retake the photo or enter manually.'
    );
  }

  if (finishReason === 'MAX_TOKENS') {
    throw new VisionScanError(
      'TRUNCATED',
      'Response was truncated before finishing. Retry with a clearer close-up photo.'
    );
  }

  const textParts = (candidate.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text as string);

  const combined = textParts.join('').trim();
  if (!combined) {
    throw new VisionScanError(
      'PARSE_ERROR',
      'Gemini returned an empty response. Retry or enter manually.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(combined);
  } catch {
    const start = combined.indexOf('{');
    const end = combined.lastIndexOf('}');
    if (start === -1 || end <= start) {
      throw new VisionScanError(
        'PARSE_ERROR',
        'Could not parse Gemini response as JSON. Retry or enter manually.'
      );
    }
    try {
      parsed = JSON.parse(combined.slice(start, end + 1));
    } catch {
      throw new VisionScanError(
        'PARSE_ERROR',
        'Could not parse Gemini response as JSON. Retry or enter manually.'
      );
    }
  }

  return validateGeminiPayload(parsed);
}

/**
 * Calls the Gemini Vision REST API using native React Native fetch() (Hermes-safe).
 * Falls back to Demo Mode strictly when NO API key is configured.
 * Never falls back silently when a key IS saved and the request fails.
 */
export async function analyzeDrinkPhoto(options: VisionScanOptions): Promise<VisionScanResult> {
  const key = options.apiKey?.trim() ?? '';
  const model = sanitizeModel(options.model);

  // Strict Demo fallback ONLY when no API key is saved in Settings
  if (!key) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    const sample = DEMO_SCANS[demoCounter % DEMO_SCANS.length];
    demoCounter += 1;
    return {
      ...sample,
      ingredients: sample.ingredients.map((i) => ({ ...i })),
      isDemo: true,
      modelUsed: 'demo',
    };
  }

  const cleanBase64 = stripBase64Prefix(options.base64Jpeg);
  if (!cleanBase64) {
    throw new VisionScanError(
      'BAD_REQUEST',
      'Image data is empty. Retake or pick another photo.'
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SCAN_TIMEOUT_MS);

  try {
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

    // Critical gemini-3.5-flash-lite compatibility:
    // - API key in x-goog-api-key header (not URL query param)
    // - Text instruction part BEFORE inlineData image part
    // - thinkingConfig.thinkingLevel = "MINIMAL" (NO thinkingBudget)
    // - Omit temperature, topK, topP, frequencyPenalty, presencePenalty
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: GEMINI_SCAN_PROMPT },
              {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          maxOutputTokens: 2048,
          thinkingConfig: {
            thinkingLevel: 'MINIMAL',
          },
        },
      }),
    });

    if (!res.ok) {
      throw mapHttpError(res.status, model);
    }

    const data = (await res.json()) as GeminiGenerateContentResponse;
    const validated = parseGeminiResponse(data);
    return {
      ...validated,
      isDemo: false,
      modelUsed: model,
    };
  } catch (err) {
    if (err instanceof VisionScanError) {
      throw new VisionScanError(err.code, redactSecret(err.message, key), err.status);
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new VisionScanError(
        'TIMEOUT',
        'Gemini scan timed out after 25 seconds. Check your connection and retry, or enter manually.'
      );
    }
    throw new VisionScanError(
      'NETWORK',
      'Unable to reach Gemini right now (offline or network error). Retry or enter manually.'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Sends a lightweight text-only ping to verify the saved Gemini API key and model ID.
 * Never logs or includes the raw key in the returned message.
 */
export async function testGeminiApiKey(
  apiKey: string,
  modelInput?: string
): Promise<ApiKeyTestResult> {
  const key = apiKey.trim();
  const model = sanitizeModel(modelInput);
  if (!key) {
    return {
      ok: false,
      model,
      code: 'INVALID_KEY',
      message: 'Enter a Gemini API key first.',
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);

  try {
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: 'Ping. Respond with OK.' }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 16,
          thinkingConfig: {
            thinkingLevel: 'MINIMAL',
          },
        },
      }),
    });

    if (!res.ok) {
      const mapped = mapHttpError(res.status, model);
      return {
        ok: false,
        model,
        status: res.status,
        code: mapped.code,
        message: mapped.message,
      };
    }

    return {
      ok: true,
      model,
      status: res.status,
      message: `Connected to ${model}. Key is valid and ready for live scanning.`,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        model,
        code: 'TIMEOUT',
        message: 'Connection timed out while testing key. Check your internet connection.',
      };
    }
    return {
      ok: false,
      model,
      code: 'NETWORK',
      message: 'Unreachable — check that you are online and try again.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
