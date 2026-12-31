import * as SQLite from 'expo-sqlite';
import { SEED_DRINKS } from './seedDrinks';

const DB_NAME = 'pourtracker.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function initDatabase(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS drinks (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      default_volume_ml REAL NOT NULL,
      default_abv_percent REAL NOT NULL,
      mixer_calories REAL NOT NULL DEFAULT 0,
      serving_presets_json TEXT NOT NULL,
      ingredients_json TEXT,
      aliases TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_used_at INTEGER,
      use_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS drink_logs (
      id TEXT PRIMARY KEY NOT NULL,
      drink_id TEXT,
      drink_name TEXT NOT NULL,
      category TEXT NOT NULL,
      volume_ml REAL NOT NULL,
      abv_percent REAL NOT NULL,
      mixer_calories REAL NOT NULL DEFAULT 0,
      quantity REAL NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      consumed_at INTEGER NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_drink_logs_consumed_at
      ON drink_logs (consumed_at DESC);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS barcode_cache (
      barcode TEXT PRIMARY KEY NOT NULL,
      drink_name TEXT NOT NULL,
      default_volume_ml REAL NOT NULL,
      abv_percent REAL NOT NULL,
      mixer_kcal_per_100ml REAL NOT NULL DEFAULT 0,
      image_url TEXT,
      raw_source TEXT NOT NULL DEFAULT 'open_food_facts',
      updated_at TEXT NOT NULL
    );
  `);

  // Seed catalog idempotently using INSERT OR IGNORE so user-added drinks
  // and usage counts are never overwritten on app upgrades or restarts.
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    for (const drink of SEED_DRINKS) {
      await db.runAsync(
        `INSERT OR IGNORE INTO drinks (
          id, name, category, default_volume_ml, default_abv_percent,
          mixer_calories, serving_presets_json, ingredients_json, aliases,
          is_custom, created_at, last_used_at, use_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, 0)`,
        [
          drink.id,
          drink.name,
          drink.category,
          drink.defaultVolumeMl,
          drink.defaultAbvPercent,
          drink.mixerCaloriesPerServing,
          JSON.stringify(drink.servingPresets),
          drink.ingredients ? JSON.stringify(drink.ingredients) : null,
          drink.aliases ?? '',
          now,
        ]
      );
    }
  });
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await initDatabase(db);
      return db;
    })();
  }
  return dbPromise;
}
