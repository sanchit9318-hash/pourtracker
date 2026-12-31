import {
  calculateDrinkMetrics,
  sumDrinkMetrics,
  type DrinkMetrics,
} from './calculations';
import { findBucketIndex, type TimeRange } from './dateUtils';

export interface LogEntryForAnalytics {
  id: string;
  consumedAt: number;
  volumeMl: number;
  abvPercent: number;
  mixerCalories: number;
  quantity: number;
}

export interface AnalyticsBucketRow {
  key: string;
  label: string;
  tableLabel: string;
  startMs: number;
  endMs: number;
  drinkCount: number; // total servings (sum of quantity)
  entryCount: number; // number of log records
  metrics: DrinkMetrics;
  calorieSharePercent: number; // 0–100 unrounded share of total kcal
}

export interface AnalyticsSnapshot {
  range: TimeRange;
  rows: AnalyticsBucketRow[];
  totals: DrinkMetrics;
  totalDrinkCount: number;
  totalEntryCount: number;
  activeBucketCount: number;
  avgPerActiveBucket: DrinkMetrics;
  avgPerDrink: DrinkMetrics;
}

const ZERO_METRICS: DrinkMetrics = {
  totalVolumeMl: 0,
  pureAlcoholMl: 0,
  pureAlcoholGrams: 0,
  effectiveAbvPercent: 0,
  alcoholCalories: 0,
  mixerCalories: 0,
  totalCalories: 0,
  standardDrinks: 0,
};

/**
 * Single canonical aggregation used by both Chart View and Table View.
 * All sums accumulate full-precision floats before any UI rounding occurs,
 * preventing rounding drift between chart bars, KPI cards, and table totals.
 */
export function buildAnalyticsSnapshot(
  entries: LogEntryForAnalytics[],
  range: TimeRange,
  standardDrinkGrams: number = 14
): AnalyticsSnapshot {
  const bucketMetrics: DrinkMetrics[][] = range.buckets.map(() => []);
  const bucketDrinkCounts: number[] = range.buckets.map(() => 0);
  const bucketEntryCounts: number[] = range.buckets.map(() => 0);
  const allMetrics: DrinkMetrics[] = [];

  let totalDrinkCount = 0;
  let totalEntryCount = 0;

  for (const entry of entries) {
    const idx = findBucketIndex(range, entry.consumedAt);
    if (idx === -1) continue;

    const m = calculateDrinkMetrics({
      volumeMlPerUnit: entry.volumeMl,
      abvPercent: entry.abvPercent,
      mixerCaloriesPerUnit: entry.mixerCalories,
      quantity: entry.quantity,
      standardDrinkGrams,
    });

    bucketMetrics[idx].push(m);
    bucketDrinkCounts[idx] += entry.quantity;
    bucketEntryCounts[idx] += 1;
    allMetrics.push(m);
    totalDrinkCount += entry.quantity;
    totalEntryCount += 1;
  }

  const totals = allMetrics.length > 0 ? sumDrinkMetrics(allMetrics, standardDrinkGrams) : { ...ZERO_METRICS };

  const rows: AnalyticsBucketRow[] = range.buckets.map((bucket, idx) => {
    const list = bucketMetrics[idx];
    const metrics = list.length > 0 ? sumDrinkMetrics(list, standardDrinkGrams) : { ...ZERO_METRICS };
    const calorieSharePercent =
      totals.totalCalories > 0 ? (metrics.totalCalories / totals.totalCalories) * 100 : 0;

    return {
      key: bucket.key,
      label: bucket.label,
      tableLabel: bucket.tableLabel,
      startMs: bucket.startMs,
      endMs: bucket.endMs,
      drinkCount: bucketDrinkCounts[idx],
      entryCount: bucketEntryCounts[idx],
      metrics,
      calorieSharePercent,
    };
  });

  const activeBucketCount = rows.filter((r) => r.drinkCount > 0).length;

  const divideMetrics = (m: DrinkMetrics, divisor: number): DrinkMetrics => {
    if (divisor <= 0) return { ...ZERO_METRICS };
    return {
      totalVolumeMl: m.totalVolumeMl / divisor,
      pureAlcoholMl: m.pureAlcoholMl / divisor,
      pureAlcoholGrams: m.pureAlcoholGrams / divisor,
      effectiveAbvPercent: m.effectiveAbvPercent,
      alcoholCalories: m.alcoholCalories / divisor,
      mixerCalories: m.mixerCalories / divisor,
      totalCalories: m.totalCalories / divisor,
      standardDrinks: m.standardDrinks / divisor,
    };
  };

  return {
    range,
    rows,
    totals,
    totalDrinkCount,
    totalEntryCount,
    activeBucketCount,
    avgPerActiveBucket: divideMetrics(totals, activeBucketCount),
    avgPerDrink: divideMetrics(totals, totalDrinkCount),
  };
}
