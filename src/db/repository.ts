import { getDatabase } from './database';
import type { DrinkCategory, DrinkIngredient, ServingPreset } from './seedDrinks';
import { buildSampleLogInputs } from './sampleData';
import type {
  AppSettings,
  BarcodeCacheRecord,
  BarcodeSource,
  CreateDrinkInput,
  CreateLogInput,
  DrinkLogRecord,
  DrinkRecord,
  UpdateLogInput,
} from './types';
import { DEFAULT_SETTINGS } from './types';
import type { StandardDrinkGrams, VolumeUnit } from '../utils/calculations';

interface RawDrinkRow {
  id: string;
  name: string;
  category: string;
  default_volume_ml: number;
  default_abv_percent: number;
  mixer_calories: number;
  serving_presets_json: string;
  ingredients_json: string | null;
  aliases: string;
  is_custom: number;
  created_at: number;
  last_used_at: number | null;
  use_count: number;
}

interface RawLogRow {
  id: string;
  drink_id: string | null;
  drink_name: string;
  category: string;
  volume_ml: number;
  abv_percent: number;
  mixer_calories: number;
  quantity: number;
  note: string;
  consumed_at: number;
  is_sample: number;
  created_at: number;
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapDrink(row: RawDrinkRow): DrinkRecord {
  const presets = safeParseJson<ServingPreset[]>(row.serving_presets_json, [
    { label: 'Default', volumeMl: row.default_volume_ml },
  ]);
  const ingredients = safeParseJson<DrinkIngredient[]>(row.ingredients_json, []);
  return {
    id: row.id,
    name: row.name,
    category: row.category as DrinkCategory,
    defaultVolumeMl: row.default_volume_ml,
    defaultAbvPercent: row.default_abv_percent,
    mixerCaloriesPerServing: row.mixer_calories,
    servingPresets: presets,
    ingredients,
    aliases: row.aliases,
    isCustom: row.is_custom === 1,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    useCount: row.use_count,
  };
}

function mapLog(row: RawLogRow): DrinkLogRecord {
  return {
    id: row.id,
    drinkId: row.drink_id,
    drinkName: row.drink_name,
    category: row.category as DrinkCategory,
    volumeMl: row.volume_ml,
    abvPercent: row.abv_percent,
    mixerCalories: row.mixer_calories,
    quantity: row.quantity,
    note: row.note,
    consumedAt: row.consumed_at,
    isSample: row.is_sample === 1,
    createdAt: row.created_at,
  };
}

// ---------------------------------------------------------------------------
// Drinks catalog
// ---------------------------------------------------------------------------

export async function getAllDrinks(): Promise<DrinkRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<RawDrinkRow>(
    `SELECT * FROM drinks
     ORDER BY is_custom DESC, use_count DESC, COALESCE(last_used_at, 0) DESC, name ASC`
  );
  return rows.map(mapDrink);
}

export async function getRecentFrequentDrinks(limit: number = 10): Promise<DrinkRecord[]> {
  const db = await getDatabase();
  const usedRows = await db.getAllAsync<RawDrinkRow>(
    `SELECT * FROM drinks
     WHERE use_count > 0
     ORDER BY (use_count * 2) DESC, COALESCE(last_used_at, 0) DESC
     LIMIT ?`,
    [limit]
  );

  if (usedRows.length >= Math.min(limit, 6)) {
    return usedRows.map(mapDrink);
  }

  // Fill with popular defaults on fresh install so the horizontal chip bar is immediately useful.
  const defaultOrder = [
    'seed-beer',
    'seed-whiskey-coke',
    'seed-gin-tonic',
    'seed-red-wine',
    'seed-mojito',
    'seed-whiskey',
    'seed-ipa',
    'seed-margarita',
  ];
  const seen = new Set(usedRows.map((r) => r.id));
  const extraIds = defaultOrder.filter((id) => !seen.has(id)).slice(0, limit - usedRows.length);
  if (extraIds.length === 0) return usedRows.map(mapDrink);

  const placeholders = extraIds.map(() => '?').join(', ');
  const extraRows = await db.getAllAsync<RawDrinkRow>(
    `SELECT * FROM drinks WHERE id IN (${placeholders})`,
    extraIds
  );
  const byId = new Map(extraRows.map((r) => [r.id, r]));
  const orderedExtras = extraIds
    .map((id) => byId.get(id))
    .filter((r): r is RawDrinkRow => r !== undefined);

  return [...usedRows, ...orderedExtras].map(mapDrink);
}

export async function createCustomDrink(input: CreateDrinkInput): Promise<DrinkRecord> {
  const db = await getDatabase();
  const id = generateId('custom');
  const now = Date.now();
  const presets: ServingPreset[] =
    input.servingPresets && input.servingPresets.length > 0
      ? input.servingPresets
      : [{ label: 'Standard', volumeMl: Math.round(input.defaultVolumeMl) }];

  await db.runAsync(
    `INSERT INTO drinks (
      id, name, category, default_volume_ml, default_abv_percent,
      mixer_calories, serving_presets_json, ingredients_json, aliases,
      is_custom, created_at, last_used_at, use_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NULL, 0)`,
    [
      id,
      input.name.trim(),
      input.category,
      input.defaultVolumeMl,
      input.defaultAbvPercent,
      input.mixerCaloriesPerServing,
      JSON.stringify(presets),
      input.ingredients && input.ingredients.length > 0 ? JSON.stringify(input.ingredients) : null,
      input.aliases ?? '',
      now,
    ]
  );

  const row = await db.getFirstAsync<RawDrinkRow>(`SELECT * FROM drinks WHERE id = ?`, [id]);
  if (!row) throw new Error('Failed to load newly saved drink.');
  return mapDrink(row);
}

export async function deleteCustomDrink(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM drinks WHERE id = ? AND is_custom = 1`, [id]);
}

// ---------------------------------------------------------------------------
// Drink logs
// ---------------------------------------------------------------------------

export async function createDrinkLog(input: CreateLogInput): Promise<DrinkLogRecord> {
  const db = await getDatabase();
  const id = generateId('log');
  const now = Date.now();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO drink_logs (
        id, drink_id, drink_name, category, volume_ml, abv_percent,
        mixer_calories, quantity, note, consumed_at, is_sample, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.drinkId,
        input.drinkName.trim(),
        input.category,
        input.volumeMl,
        input.abvPercent,
        input.mixerCalories,
        input.quantity,
        (input.note ?? '').trim(),
        input.consumedAt,
        input.isSample ? 1 : 0,
        now,
      ]
    );

    if (input.drinkId && !input.isSample) {
      await db.runAsync(
        `UPDATE drinks SET use_count = use_count + 1, last_used_at = ? WHERE id = ?`,
        [input.consumedAt, input.drinkId]
      );
    }
  });

  const row = await db.getFirstAsync<RawLogRow>(`SELECT * FROM drink_logs WHERE id = ?`, [id]);
  if (!row) throw new Error('Failed to read created drink log.');
  return mapLog(row);
}

export async function updateDrinkLog(input: UpdateLogInput): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE drink_logs
     SET drink_name = ?, category = ?, volume_ml = ?, abv_percent = ?,
         mixer_calories = ?, quantity = ?, note = ?, consumed_at = ?
     WHERE id = ?`,
    [
      input.drinkName.trim(),
      input.category,
      input.volumeMl,
      input.abvPercent,
      input.mixerCalories,
      input.quantity,
      input.note.trim(),
      input.consumedAt,
      input.id,
    ]
  );
}

export async function deleteDrinkLog(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM drink_logs WHERE id = ?`, [id]);
}

export async function getLogsInRange(startMs: number, endMs: number): Promise<DrinkLogRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<RawLogRow>(
    `SELECT * FROM drink_logs
     WHERE consumed_at >= ? AND consumed_at < ?
     ORDER BY consumed_at DESC`,
    [startMs, endMs]
  );
  return rows.map(mapLog);
}

export async function getAllLogs(): Promise<DrinkLogRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<RawLogRow>(
    `SELECT * FROM drink_logs ORDER BY consumed_at DESC`
  );
  return rows.map(mapLog);
}

export async function countSampleLogs(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM drink_logs WHERE is_sample = 1`
  );
  return row?.cnt ?? 0;
}

export async function loadSampleData(): Promise<number> {
  const db = await getDatabase();
  const samples = buildSampleLogInputs(new Date());
  const now = Date.now();

  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM drink_logs WHERE is_sample = 1`);
    for (const s of samples) {
      await db.runAsync(
        `INSERT INTO drink_logs (
          id, drink_id, drink_name, category, volume_ml, abv_percent,
          mixer_calories, quantity, note, consumed_at, is_sample, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          generateId('sample'),
          s.drinkId,
          s.drinkName,
          s.category,
          s.volumeMl,
          s.abvPercent,
          s.mixerCalories,
          s.quantity,
          s.note ?? '',
          s.consumedAt,
          now,
        ]
      );
    }
  });

  return samples.length;
}

export async function clearSampleData(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM drink_logs WHERE is_sample = 1`);
}

export async function clearAllLogs(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM drink_logs`);
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function getAppSettings(): Promise<AppSettings> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM settings`
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const volumeUnitRaw = map.get('volumeUnit');
  const volumeUnit: VolumeUnit = volumeUnitRaw === 'oz' ? 'oz' : 'ml';

  const stdRaw = Number(map.get('standardDrinkGrams'));
  const standardDrinkGrams: StandardDrinkGrams =
    stdRaw === 8 || stdRaw === 10 || stdRaw === 14 ? stdRaw : DEFAULT_SETTINGS.standardDrinkGrams;

  return { volumeUnit, standardDrinkGrams };
}

export async function setAppSetting(key: keyof AppSettings, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

// ---------------------------------------------------------------------------
// Barcode cache (offline Open Food Facts + user-verified entries)
// ---------------------------------------------------------------------------

interface RawBarcodeCacheRow {
  barcode: string;
  drink_name: string;
  default_volume_ml: number;
  abv_percent: number;
  mixer_kcal_per_100ml: number;
  image_url: string | null;
  raw_source: string;
  updated_at: string;
}

export async function getBarcodeCache(barcode: string): Promise<BarcodeCacheRecord | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<RawBarcodeCacheRow>(
    `SELECT * FROM barcode_cache WHERE barcode = ?`,
    [barcode.trim()]
  );
  if (!row) return null;
  return {
    barcode: row.barcode,
    drinkName: row.drink_name,
    defaultVolumeMl: row.default_volume_ml,
    abvPercent: row.abv_percent,
    mixerKcalPer100ml: row.mixer_kcal_per_100ml,
    imageUrl: row.image_url,
    rawSource: (row.raw_source as BarcodeSource) || 'open_food_facts',
    updatedAt: row.updated_at,
  };
}

export async function upsertBarcodeCache(entry: {
  barcode: string;
  drinkName: string;
  defaultVolumeMl: number;
  abvPercent: number;
  mixerKcalPer100ml: number;
  imageUrl?: string | null;
  rawSource: BarcodeSource;
}): Promise<void> {
  const db = await getDatabase();
  const updatedAt = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO barcode_cache (
      barcode, drink_name, default_volume_ml, abv_percent,
      mixer_kcal_per_100ml, image_url, raw_source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(barcode) DO UPDATE SET
      drink_name = excluded.drink_name,
      default_volume_ml = excluded.default_volume_ml,
      abv_percent = excluded.abv_percent,
      mixer_kcal_per_100ml = excluded.mixer_kcal_per_100ml,
      image_url = COALESCE(excluded.image_url, barcode_cache.image_url),
      raw_source = excluded.raw_source,
      updated_at = excluded.updated_at`,
    [
      entry.barcode.trim(),
      entry.drinkName.trim() || 'Scanned Drink',
      Math.max(0, entry.defaultVolumeMl),
      Math.max(0, Math.min(96, entry.abvPercent)),
      Math.max(0, entry.mixerKcalPer100ml),
      entry.imageUrl ?? null,
      entry.rawSource,
      updatedAt,
    ]
  );
}
