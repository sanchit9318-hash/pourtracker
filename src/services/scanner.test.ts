import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  analyzeDrinkPhoto,
  parseGeminiResponse,
  testGeminiApiKey,
  validateGeminiPayload,
  VisionScanError,
} from './visionScanner';
import {
  computeMixerKcalPer100ml,
  getBarcodeCandidates,
  lookupBarcode,
  parseOpenFoodFactsProduct,
} from './barcodeLookup';
import { calculateDrinkMetrics } from '../utils/calculations';
import type { BarcodeCacheRecord } from '../db/types';

describe('visionScanner.ts (Gemini REST integration)', () => {
  it('uses Demo Mode strictly when gemini_api_key is empty', async () => {
    const res = await analyzeDrinkPhoto({
      base64Jpeg: '',
      apiKey: '',
      model: 'gemini-3.5-flash-lite',
    });
    assert.equal(res.isDemo, true);
    assert.equal(res.modelUsed, 'demo');
    assert.ok(res.ingredients.length > 0);
  });

  it('sends gemini-3.5-flash-lite compatible REST request with x-goog-api-key header', async () => {
    const originalFetch = globalThis.fetch;
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      capturedBody = JSON.parse(String(init?.body ?? '{}'));
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      drinkName: 'Lagunitas IPA',
                      isAlcoholic: true,
                      ingredients: [
                        {
                          name: 'IPA',
                          estimatedVolumeMl: 355,
                          abvPercent: 6.2,
                          mixerCalories: 72,
                        },
                      ],
                      confidence: 'high',
                      confidenceNote: 'Label clearly shows 6.2% ABV and 12 fl oz.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    try {
      const result = await analyzeDrinkPhoto({
        base64Jpeg: 'data:image/jpeg;base64,AAAA',
        apiKey: 'secret-test-key-123',
        model: 'gemini-3.5-flash-lite',
      });

      assert.equal(result.isDemo, false);
      assert.equal(result.modelUsed, 'gemini-3.5-flash-lite');
      assert.ok(!capturedUrl.includes('key='), 'API key must NOT be in URL query');
      assert.equal(capturedHeaders['x-goog-api-key'], 'secret-test-key-123');

      const parts = ((capturedBody.contents as Array<{ parts: Array<Record<string, unknown>> }>)[0]).parts;
      assert.ok('text' in parts[0], 'text part must come before inlineData');
      assert.ok('inlineData' in parts[1], 'second part must be inlineData');
      assert.equal((parts[1].inlineData as { data: string }).data, 'AAAA');

      const genCfg = capturedBody.generationConfig as Record<string, unknown>;
      assert.equal(genCfg.responseMimeType, 'application/json');
      assert.equal(genCfg.maxOutputTokens, 2048);
      assert.deepEqual(genCfg.thinkingConfig, { thinkingLevel: 'MINIMAL' });
      assert.equal('thinkingBudget' in (genCfg.thinkingConfig as Record<string, unknown>), false);
      assert.equal('temperature' in genCfg, false);
      assert.equal('topK' in genCfg, false);
      assert.equal('topP' in genCfg, false);
      assert.equal('frequencyPenalty' in genCfg, false);
      assert.equal('presencePenalty' in genCfg, false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('clamps ABV to 0-96, rejects NaN volumes, and preserves empty ingredients', () => {
    const empty = validateGeminiPayload({
      drinkName: 'Blurry Photo',
      isAlcoholic: false,
      ingredients: [],
      confidence: 'low',
      confidenceNote: 'Too dark to read label.',
    });
    assert.equal(empty.ingredients.length, 0);
    assert.equal(empty.confidence, 'low');

    const clamped = validateGeminiPayload({
      drinkName: 'Rectified Spirit',
      isAlcoholic: true,
      ingredients: [
        { name: 'Spirit', estimatedVolumeMl: 30, abvPercent: 120, mixerCalories: -5 },
        { name: 'Bad', estimatedVolumeMl: Number.NaN, abvPercent: 40, mixerCalories: 0 },
      ],
      confidence: 'medium',
      confidenceNote: 'Clamped values.',
    });
    assert.equal(clamped.ingredients.length, 1);
    assert.equal(clamped.ingredients[0].abvPercent, 96);
    assert.equal(clamped.ingredients[0].mixerCalories, 0);
  });

  it('handles MAX_TOKENS and SAFETY finishReason gracefully', () => {
    assert.throws(
      () => parseGeminiResponse({ candidates: [{ finishReason: 'MAX_TOKENS' }] }),
      (err: unknown) => err instanceof VisionScanError && err.code === 'TRUNCATED'
    );
    assert.throws(
      () => parseGeminiResponse({ candidates: [{ finishReason: 'SAFETY' }] }),
      (err: unknown) => err instanceof VisionScanError && err.code === 'SAFETY_BLOCKED'
    );
  });

  it('maps HTTP 400, 401, 429, and 503 cleanly without leaking API key', async () => {
    const originalFetch = globalThis.fetch;
    const cases: Array<[number, string]> = [
      [400, 'BAD_REQUEST'],
      [401, 'INVALID_KEY'],
      [403, 'INVALID_KEY'],
      [429, 'RATE_LIMITED'],
      [503, 'SERVICE_BUSY'],
    ];

    try {
      for (const [status, expectedCode] of cases) {
        globalThis.fetch = (async () => new Response('fail', { status })) as typeof fetch;
        await assert.rejects(
          () => analyzeDrinkPhoto({ base64Jpeg: 'AAAA', apiKey: 'my-secret-xyz', model: 'bad-model' }),
          (err: unknown) =>
            err instanceof VisionScanError &&
            err.code === expectedCode &&
            !err.message.includes('my-secret-xyz')
        );
      }

      globalThis.fetch = (async () => new Response('{}', { status: 200 })) as typeof fetch;
      const ping = await testGeminiApiKey('my-secret-xyz', 'gemini-3.5-flash-lite');
      assert.equal(ping.ok, true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('barcodeLookup.ts (Open Food Facts v2 & offline cache)', () => {
  it('prevents ethanol calorie double-counting on a 330 ml 5% beer (43 kcal/100g)', () => {
    const parsed = parseOpenFoodFactsProduct('5000159461122', {
      code: '5000159461122',
      brands: 'Heineken',
      product_name_en: 'Lager Beer',
      product_quantity: 330,
      product_quantity_unit: 'ml',
      nutriments: {
        alcohol: 5,
        'energy-kcal_100g': 43,
      },
    });

    assert.equal(parsed.estimatedVolumeMl, 330);
    assert.equal(parsed.abvPercent, 5);
    assert.equal(parsed.missingAbvWarning, false);

    // ethanolKcalPer100ml = 5 * 0.789 * 7 = 27.615 -> mixer ≈ 15.4/100ml -> ≈ 50.8 for 330ml
    assert.ok(parsed.mixerCalories > 49 && parsed.mixerCalories < 52);

    const calc = calculateDrinkMetrics({
      volumeMlPerUnit: parsed.estimatedVolumeMl,
      abvPercent: parsed.abvPercent,
      mixerCaloriesPerUnit: parsed.mixerCalories,
      quantity: 1,
    });
    // ~91.1 ethanol kcal + ~50.8 mixer kcal = ~141.9 total kcal (NOT ~233 kcal!)
    assert.ok(calc.alcoholCalories > 90 && calc.alcoholCalories < 92);
    assert.ok(calc.totalCalories > 140 && calc.totalCalories < 144);
  });

  it('falls back to carb/protein/fat macros when energy-kcal_100g is absent', () => {
    const { mixerKcalPer100ml } = computeMixerKcalPer100ml(5, {
      carbohydrates_100g: 3.5,
      proteins_100g: 0.5,
      fat_100g: 0,
    });
    assert.equal(mixerKcalPer100ml, 16);
  });

  it('flags missing ABV% on alcoholic product with low confidence warning', () => {
    const parsed = parseOpenFoodFactsProduct('1234567890123', {
      product_name: 'Craft Stout Beer',
      quantity: '50 cl',
      nutriments: {},
    });
    assert.equal(parsed.estimatedVolumeMl, 500);
    assert.equal(parsed.abvPercent, 0);
    assert.equal(parsed.confidence, 'low');
    assert.equal(parsed.missingAbvWarning, true);
  });

  it('returns cached barcode immediately without calling network fetch', async () => {
    let fetchCalled = false;
    const cached: BarcodeCacheRecord = {
      barcode: '5000159461122',
      drinkName: 'Saved Lager',
      defaultVolumeMl: 330,
      abvPercent: 5,
      mixerKcalPer100ml: 15.4,
      imageUrl: null,
      rawSource: 'user_verified',
      updatedAt: '2026-12-30T00:00:00.000Z',
    };

    const res = await lookupBarcode(
      '5000159461122',
      {},
      {
        getCache: async () => cached,
        setCache: async () => {},
        fetchImpl: (async () => {
          fetchCalled = true;
          throw new Error('Should not hit network on cache hit');
        }) as typeof fetch,
      }
    );

    assert.equal(fetchCalled, false);
    assert.equal(res.found, true);
    if (res.found) {
      assert.equal(res.drink.source, 'local_cache');
      assert.equal(res.drink.drinkName, 'Saved Lager');
    }
  });

  it('tries leading-zero EAN-13 candidate for 12-digit UPC-A codes', async () => {
    assert.deepEqual(getBarcodeCandidates('012345678905'), ['012345678905', '0012345678905']);

    const seenUrls: string[] = [];
    const res = await lookupBarcode(
      '012345678905',
      {},
      {
        getCache: async () => null,
        setCache: async () => {},
        fetchImpl: (async (url: string | URL | Request) => {
          const u = String(url);
          seenUrls.push(u);
          if (u.includes('/012345678905?')) {
            return new Response(JSON.stringify({ status: 0 }), { status: 404 });
          }
          return new Response(
            JSON.stringify({
              status: 1,
              product: {
                code: '0012345678905',
                product_name: 'Pale Ale',
                quantity: '12 fl oz',
                nutriments: { alcohol: 5.5, 'energy-kcal_100g': 46 },
              },
            }),
            { status: 200 }
          );
        }) as typeof fetch,
      }
    );

    assert.equal(seenUrls.length, 2);
    assert.ok(seenUrls[0].includes('quantity,product_quantity,product_quantity_unit'));
    assert.equal(res.found, true);
    if (res.found) {
      assert.equal(res.drink.estimatedVolumeMl, 355);
    }
  });
});
