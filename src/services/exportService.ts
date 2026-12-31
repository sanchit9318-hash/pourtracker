import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { AppSettings, DrinkLogRecord, DrinkRecord } from '../db/types';
import { calculateDrinkMetrics } from '../utils/calculations';

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function makeTimestampSlug(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export async function exportLogsAsCsv(
  logs: DrinkLogRecord[],
  settings: AppSettings
): Promise<string> {
  const header = [
    'id',
    'consumed_at_iso',
    'drink_name',
    'category',
    'quantity',
    'volume_ml_per_unit',
    'total_volume_ml',
    'abv_percent',
    'pure_alcohol_ml',
    'pure_alcohol_g',
    'standard_drinks',
    'alcohol_kcal',
    'mixer_carb_kcal',
    'total_kcal',
    'note',
    'is_sample',
  ].join(',');

  const lines = logs.map((log) => {
    const m = calculateDrinkMetrics({
      volumeMlPerUnit: log.volumeMl,
      abvPercent: log.abvPercent,
      mixerCaloriesPerUnit: log.mixerCalories,
      quantity: log.quantity,
      standardDrinkGrams: settings.standardDrinkGrams,
    });
    return [
      log.id,
      new Date(log.consumedAt).toISOString(),
      log.drinkName,
      log.category,
      log.quantity,
      log.volumeMl.toFixed(1),
      m.totalVolumeMl.toFixed(1),
      log.abvPercent.toFixed(2),
      m.pureAlcoholMl.toFixed(2),
      m.pureAlcoholGrams.toFixed(2),
      m.standardDrinks.toFixed(3),
      m.alcoholCalories.toFixed(1),
      m.mixerCalories.toFixed(1),
      m.totalCalories.toFixed(1),
      log.note,
      log.isSample,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = [header, ...lines].join('\n');
  const filename = `pourtracker-logs-${makeTimestampSlug()}.csv`;
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(csvContent);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Export PourTracker CSV',
    });
  }

  return file.uri;
}

export async function exportBackupAsJson(
  logs: DrinkLogRecord[],
  drinks: DrinkRecord[],
  settings: AppSettings
): Promise<string> {
  const payload = {
    app: 'PourTracker',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    customDrinks: drinks.filter((d) => d.isCustom),
    logs,
  };

  const jsonContent = JSON.stringify(payload, null, 2);
  const filename = `pourtracker-backup-${makeTimestampSlug()}.json`;
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(jsonContent);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Export PourTracker JSON Backup',
    });
  }

  return file.uri;
}
