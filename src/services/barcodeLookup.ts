import type { BarcodeCacheRecord, BarcodeSource } from '../db/types';
import {
  ALCOHOL_KCAL_PER_GRAM,
  ETHANOL_DENSITY_G_PER_ML,
  ML_PER_FL_OZ,
} from '../utils/calculations';

/**
 * Required identifying header for Open Food Facts API v2.
 * Update the contact email before distributing builds publicly.
 */
export const OPEN_FOOD_FACTS_USER_AGENT =
  'PourTracker/1.0 (replace-with-your-contact-email@example.com)';

const OFF_API_BASE = 'https://world.openfoodfacts.org/api/v2/product';
const OFF_FIELDS =
  'code,status,product_name,product_name_en,brands,quantity,product_quantity,product_quantity_unit,serving_size,serving_quantity,image_front_small_url,nutriments';
const REQUEST_TIMEOUT_MS = 10_000;

export interface ParsedBarcodeDrink {
  barcode: string;
  drinkName: string;
  estimatedVolumeMl: number;
  abvPercent: number;
  mixerCalories: number; // already scaled to estimatedVolumeMl
  mixerKcalPer100ml: number;
  confidence: 'high' | 'medium' | 'low';
  confidenceNote: string;
  missingAbvWarning: boolean;
  imageUrl: string | null;
  source: 'open_food_facts' | 'local_cache';
  cacheSource?: BarcodeSource;
}

export type BarcodeLookupFailureReason = 'not_found' | 'network_error' | 'rate_limited';

export type BarcodeLookupResult =
  | { found: true; drink: ParsedBarcodeDrink }
  | { found: false; reason: BarcodeLookupFailureReason; barcode: string; message: string };

interface OffProductPayload {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  quantity?: string;
  product_quantity?: number | string;
  product_quantity_unit?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  image_front_small_url?: string;
  nutriments?: Record<string, unknown>;
}

interface OffApiResponse {
  code?: string;
  status?: number;
  product?: OffProductPayload;
}

export interface BarcodeLookupDeps {
  getCache?: (barcode: string) => Promise<BarcodeCacheRecord | null>;
  setCache?: (entry: {
    barcode: string;
    drinkName: string;
    defaultVolumeMl: number;
    abvPercent: number;
    mixerKcalPer100ml: number;
    imageUrl?: string | null;
    rawSource: BarcodeSource;
  }) => Promise<void>;
  fetchImpl?: typeof fetch;
}

const inFlightRequests = new Map<string, Promise<BarcodeLookupResult>>();

export function normalizeBarcode(raw: string): string {
  return raw.trim().replace(/\s+/g, '');
}

/**
 * Returns candidate barcodes to query (exact barcode, plus leading-0 EAN-13
 * variant when given a 12-digit UPC-A).
 */
export function getBarcodeCandidates(raw: string): string[] {
  const clean = normalizeBarcode(raw);
  if (!clean) return [];
  if (/^\d{12}$/.test(clean)) {
    return [clean, `0${clean}`];
  }
  return [clean];
}

function buildDrinkName(product: OffProductPayload): string {
  const baseName = (product.product_name_en || product.product_name || '').trim();
  const brand = (product.brands || '').split(',')[0]?.trim() || '';

  if (brand && baseName) {
    if (baseName.toLowerCase().startsWith(brand.toLowerCase())) {
      return baseName;
    }
    return `${brand} ${baseName}`;
  }
  return baseName || brand || 'Packaged Beverage';
}

function looksLikeSpirit(name: string): boolean {
  return /\b(whiskey|whisky|bourbon|scotch|vodka|gin|rum|tequila|brandy|cognac|mezcal|liqueur|schnapps|absinthe|soju)\b/i.test(
    name
  );
}

function looksLikeAlcohol(name: string): boolean {
  return /\b(beer|lager|ale|ipa|stout|porter|pilsner|cider|wine|prosecco|champagne|sake|whiskey|whisky|bourbon|scotch|vodka|gin|rum|tequila|brandy|cognac|mezcal|liqueur|cocktail|spritz|seltzer|alcohol|abv)\b/i.test(
    name
  );
}

function convertUnitToMl(amount: number, rawUnit: string): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const u = rawUnit.trim().toLowerCase().replace(/\.$/, '');
  if (u === 'ml' || u === 'milliliter' || u === 'milliliters') return amount;
  if (u === 'cl' || u === 'centiliter' || u === 'centiliters') return amount * 10;
  if (u === 'l' || u === 'liter' || u === 'liters' || u === 'litre' || u === 'litres') {
    return amount * 1000;
  }
  if (u === 'fl oz' || u === 'floz' || u === 'oz') return amount * ML_PER_FL_OZ;
  return null;
}

function parseFreeTextVolumeMl(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.match(/(\d+(?:[.,]\d+)?)\s*(ml|cl|fl\.?\s*oz|oz|l|liters?|litres?)\b/i);
  if (!match) return null;
  const num = Number(match[1].replace(',', '.'));
  return convertUnitToMl(num, match[2].replace(/\s+/g, ' '));
}

function parseSafeNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

/**
 * Computes non-alcohol mixer/carb calories per 100 ml while preventing
 * ethanol calorie double-counting inside calculations.ts.
 */
export function computeMixerKcalPer100ml(
  abvPercent: number,
  nutriments?: Record<string, unknown>
): { mixerKcalPer100ml: number; note: string | null } {
  const safeAbv = Math.max(0, Math.min(96, Number.isFinite(abvPercent) ? abvPercent : 0));
  const ethanolKcalPer100ml = safeAbv * ETHANOL_DENSITY_G_PER_ML * ALCOHOL_KCAL_PER_GRAM;

  const totalKcal = parseSafeNumber(nutriments?.['energy-kcal_100g']);
  if (totalKcal !== null && totalKcal > 0) {
    const residual = Math.max(0, totalKcal - ethanolKcalPer100ml);
    return {
      mixerKcalPer100ml: Math.round(residual * 10) / 10,
      note: null,
    };
  }

  const carbs = parseSafeNumber(nutriments?.['carbohydrates_100g']) ?? 0;
  const protein = parseSafeNumber(nutriments?.['proteins_100g']) ?? 0;
  const fat = parseSafeNumber(nutriments?.['fat_100g']) ?? 0;
  if (carbs > 0 || protein > 0 || fat > 0) {
    const approx = Math.max(0, carbs * 4 + protein * 4 + fat * 9);
    return {
      mixerKcalPer100ml: Math.round(approx * 10) / 10,
      note: 'Non-alcohol kcal approximated from carbs/protein/fat.',
    };
  }

  return {
    mixerKcalPer100ml: 0,
    note: 'Carb/mixer calories unavailable — adjust manually if needed.',
  };
}

/**
 * Maps an Open Food Facts API v2 product payload into our confirmation sheet schema.
 */
export function parseOpenFoodFactsProduct(
  barcode: string,
  product: OffProductPayload
): ParsedBarcodeDrink {
  const drinkName = buildDrinkName(product);
  const notes: string[] = [];

  // 1. Parse container & serving volume
  const prodQty = parseSafeNumber(product.product_quantity);
  const containerFromStructured =
    prodQty !== null && product.product_quantity_unit
      ? convertUnitToMl(prodQty, product.product_quantity_unit)
      : null;
  const containerMl = containerFromStructured ?? parseFreeTextVolumeMl(product.quantity);

  const servingQty = parseSafeNumber(product.serving_quantity);
  const servingMl =
    servingQty !== null && servingQty > 0
      ? servingQty
      : parseFreeTextVolumeMl(product.serving_size);

  const isSpirit = looksLikeSpirit(drinkName);
  let estimatedVolumeMl: number;

  if (servingMl !== null && containerMl !== null && servingMl < containerMl) {
    estimatedVolumeMl = Math.round(servingMl);
    notes.push(`Using serving size ${estimatedVolumeMl} ml (container: ${Math.round(containerMl)} ml).`);
  } else if (containerMl !== null && containerMl <= 500 && !isSpirit) {
    estimatedVolumeMl = Math.round(containerMl);
    notes.push(`Using full ${estimatedVolumeMl} ml container.`);
  } else if (containerMl !== null && containerMl > 500) {
    estimatedVolumeMl = isSpirit ? 45 : 150;
    notes.push(
      `Container is ${Math.round(containerMl)} ml — defaulting to a ${estimatedVolumeMl} ml pour.`
    );
  } else if (servingMl !== null) {
    estimatedVolumeMl = Math.round(servingMl);
  } else {
    estimatedVolumeMl = isSpirit ? 30 : 330;
    notes.push(`Volume not listed — defaulted to ${estimatedVolumeMl} ml.`);
  }

  // 2. Parse ABV%
  const rawAlcohol =
    parseSafeNumber(product.nutriments?.alcohol) ??
    parseSafeNumber(product.nutriments?.alcohol_100g);
  const abvPercent =
    rawAlcohol !== null && rawAlcohol >= 0
      ? Math.max(0, Math.min(96, Math.round(rawAlcohol * 10) / 10))
      : 0;

  const missingAbvWarning = abvPercent === 0 && looksLikeAlcohol(drinkName);
  if (missingAbvWarning) {
    notes.unshift('ABV% missing in Open Food Facts — verify or scan the label with AI.');
  }

  // 3. Compute non-alcohol mixer/carb calories without double-counting ethanol kcal
  const { mixerKcalPer100ml, note: mixerNote } = computeMixerKcalPer100ml(
    abvPercent,
    product.nutriments
  );
  if (mixerNote) {
    notes.push(mixerNote);
  }

  const mixerCalories = Math.round((mixerKcalPer100ml * estimatedVolumeMl) / 100 * 10) / 10;

  let confidence: 'high' | 'medium' | 'low' = 'high';
  if (missingAbvWarning) {
    confidence = 'low';
  } else if (containerMl === null || mixerNote !== null) {
    confidence = 'medium';
  }

  return {
    barcode: product.code?.trim() || barcode,
    drinkName,
    estimatedVolumeMl,
    abvPercent,
    mixerCalories,
    mixerKcalPer100ml,
    confidence,
    confidenceNote: notes.join(' ') || 'Data fetched from Open Food Facts — confirm pour size.',
    missingAbvWarning,
    imageUrl: product.image_front_small_url || null,
    source: 'open_food_facts',
  };
}

function mapCacheToParsedDrink(cached: BarcodeCacheRecord): ParsedBarcodeDrink {
  const mixerCalories =
    Math.round((cached.mixerKcalPer100ml * cached.defaultVolumeMl) / 100 * 10) / 10;
  const missingAbvWarning = cached.abvPercent === 0 && looksLikeAlcohol(cached.drinkName);
  return {
    barcode: cached.barcode,
    drinkName: cached.drinkName,
    estimatedVolumeMl: cached.defaultVolumeMl,
    abvPercent: cached.abvPercent,
    mixerCalories,
    mixerKcalPer100ml: cached.mixerKcalPer100ml,
    confidence: missingAbvWarning ? 'low' : 'high',
    confidenceNote: missingAbvWarning
      ? 'ABV% missing — verify or scan the label with AI.'
      : cached.rawSource === 'user_verified'
        ? 'Loaded from your saved local barcode cache.'
        : 'Loaded from offline Open Food Facts cache.',
    missingAbvWarning,
    imageUrl: cached.imageUrl,
    source: 'local_cache',
    cacheSource: cached.rawSource,
  };
}

async function fetchSingleCandidate(
  barcode: string,
  fetchImpl: typeof fetch
): Promise<BarcodeLookupResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `${OFF_API_BASE}/${encodeURIComponent(barcode)}?fields=${OFF_FIELDS}`;
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        'User-Agent': OPEN_FOOD_FACTS_USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (res.status === 429) {
      return {
        found: false,
        reason: 'rate_limited',
        barcode,
        message: 'Open Food Facts rate limit reached. Wait a moment and scan again.',
      };
    }

    if (res.status === 404) {
      return {
        found: false,
        reason: 'not_found',
        barcode,
        message: `Barcode ${barcode} was not found in Open Food Facts.`,
      };
    }

    if (!res.ok) {
      return {
        found: false,
        reason: 'network_error',
        barcode,
        message: `Could not reach Open Food Facts (HTTP ${res.status}).`,
      };
    }

    const data = (await res.json()) as OffApiResponse;
    if (data.status !== 1 || !data.product) {
      return {
        found: false,
        reason: 'not_found',
        barcode,
        message: `Barcode ${barcode} was not found in Open Food Facts.`,
      };
    }

    const parsed = parseOpenFoodFactsProduct(barcode, data.product);
    return { found: true, drink: parsed };
  } catch {
    return {
      found: false,
      reason: 'network_error',
      barcode,
      message: 'Offline or request timed out reaching Open Food Facts.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function getDefaultCacheFns() {
  const repo = await import('../db/repository');
  return {
    getCache: repo.getBarcodeCache,
    setCache: repo.upsertBarcodeCache,
  };
}

/**
 * Looks up a barcode in SQLite cache first, then falls back to Open Food Facts API v2.
 * Deduplicates concurrent requests per barcode and supports UPC-A -> EAN-13 retry.
 */
export async function lookupBarcode(
  rawBarcode: string,
  options?: { forceRefresh?: boolean },
  deps?: BarcodeLookupDeps
): Promise<BarcodeLookupResult> {
  const candidates = getBarcodeCandidates(rawBarcode);
  const primary = candidates[0];
  if (!primary) {
    return {
      found: false,
      reason: 'not_found',
      barcode: rawBarcode,
      message: 'Invalid empty barcode.',
    };
  }

  const defaults = !deps?.getCache || !deps?.setCache ? await getDefaultCacheFns() : null;
  const getCache = deps?.getCache ?? defaults!.getCache;
  const setCache = deps?.setCache ?? defaults!.setCache;
  const fetchImpl = deps?.fetchImpl ?? fetch;

  // 1. Check offline SQLite cache FIRST (unless user tapped "Refresh from web")
  if (!options?.forceRefresh) {
    for (const code of candidates) {
      const cached = await getCache(code);
      if (cached) {
        return { found: true, drink: mapCacheToParsedDrink(cached) };
      }
    }
  }

  // 2. Deduplicate concurrent in-flight network reads
  const inflightKey = `${primary}:${options?.forceRefresh ? 'refresh' : 'std'}`;
  const existing = inFlightRequests.get(inflightKey);
  if (existing) return existing;

  const task = (async (): Promise<BarcodeLookupResult> => {
    let lastFailure: BarcodeLookupResult = {
      found: false,
      reason: 'not_found',
      barcode: primary,
      message: `Barcode ${primary} was not found in Open Food Facts.`,
    };

    for (const code of candidates) {
      const res = await fetchSingleCandidate(code, fetchImpl);
      if (res.found) {
        // Persist successful lookup under primary scanned barcode for instant offline hits
        await setCache({
          barcode: primary,
          drinkName: res.drink.drinkName,
          defaultVolumeMl: res.drink.estimatedVolumeMl,
          abvPercent: res.drink.abvPercent,
          mixerKcalPer100ml: res.drink.mixerKcalPer100ml,
          imageUrl: res.drink.imageUrl,
          rawSource: 'open_food_facts',
        }).catch(() => {});

        return {
          found: true,
          drink: {
            ...res.drink,
            barcode: primary,
          },
        };
      }
      lastFailure = { ...res, barcode: primary };
      if (res.reason === 'rate_limited' || res.reason === 'network_error') {
        break;
      }
    }

    return lastFailure;
  })();

  inFlightRequests.set(inflightKey, task);
  try {
    return await task;
  } finally {
    inFlightRequests.delete(inflightKey);
  }
}
