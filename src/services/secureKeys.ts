import * as SecureStore from 'expo-secure-store';

export const SECURE_KEYS = {
  apiKey: 'gemini_api_key',
  model: 'gemini_model',
} as const;

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const GEMINI_MODEL_PRESETS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
] as const;

export function normalizeModelId(raw: string | null | undefined): string {
  const cleaned = (raw ?? '').trim().replace(/^models\//i, '');
  return cleaned.length > 0 ? cleaned : DEFAULT_GEMINI_MODEL;
}

/**
 * Stores Gemini Vision settings strictly in Android Keystore via expo-secure-store.
 * Never hardcodes keys or logs secret values.
 */
export async function getGeminiApiKey(): Promise<string | null> {
  try {
    const val = await SecureStore.getItemAsync(SECURE_KEYS.apiKey);
    const cleaned = val?.trim() ?? '';
    return cleaned.length > 0 ? cleaned : null;
  } catch {
    return null;
  }
}

export async function setGeminiApiKey(apiKey: string): Promise<void> {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    await SecureStore.deleteItemAsync(SECURE_KEYS.apiKey);
    return;
  }
  await SecureStore.setItemAsync(SECURE_KEYS.apiKey, cleaned, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED,
  });
}

export async function clearGeminiApiKey(): Promise<void> {
  await SecureStore.deleteItemAsync(SECURE_KEYS.apiKey);
}

export async function getGeminiModel(): Promise<string> {
  try {
    const stored = await SecureStore.getItemAsync(SECURE_KEYS.model);
    return normalizeModelId(stored);
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export async function setGeminiModel(model: string): Promise<string> {
  const normalized = normalizeModelId(model);
  await SecureStore.setItemAsync(SECURE_KEYS.model, normalized, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED,
  });
  return normalized;
}

export async function getGeminiConfigStatus(): Promise<{
  configured: boolean;
  model: string;
}> {
  const [key, model] = await Promise.all([getGeminiApiKey(), getGeminiModel()]);
  return {
    configured: Boolean(key),
    model,
  };
}
