import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALCOHOL_KCAL_PER_GRAM,
  ETHANOL_DENSITY_G_PER_ML,
  calculateAlcoholCalories,
  calculateDrinkMetrics,
  calculateEffectiveAbv,
  calculateFromIngredients,
  calculatePureAlcoholGrams,
  calculatePureAlcoholMl,
  calculateStandardDrinks,
  mlToOz,
  ozToMl,
  scaleMixerCalories,
  sumDrinkMetrics,
} from './calculations';
import { buildAnalyticsSnapshot } from './analytics';
import {
  buildTimeRange,
  findBucketIndex,
  shiftAnchorDate,
  startOfLocalWeekMonday,
} from './dateUtils';

describe('calculations.ts', () => {
  it('computes pure alcohol ml, mass (g), and alcohol kcal accurately', () => {
    const pureMl = calculatePureAlcoholMl(330, 5.0);
    assert.ok(Math.abs(pureMl - 16.5) < 1e-9);

    const grams = calculatePureAlcoholGrams(pureMl);
    assert.ok(Math.abs(grams - 16.5 * ETHANOL_DENSITY_G_PER_ML) < 1e-9);

    const kcal = calculateAlcoholCalories(grams);
    assert.ok(Math.abs(kcal - grams * ALCOHOL_KCAL_PER_GRAM) < 1e-9);
    // 16.5 * 0.789 * 7 = 91.1295
    assert.ok(Math.abs(kcal - 91.1295) < 1e-6);
  });

  it('computes drink metrics including quantity and mixer calories', () => {
    const m = calculateDrinkMetrics({
      volumeMlPerUnit: 195,
      abvPercent: 9.2,
      mixerCaloriesPerUnit: 63,
      quantity: 2,
      standardDrinkGrams: 14,
    });

    assert.ok(Math.abs(m.totalVolumeMl - 390) < 1e-9);
    assert.ok(Math.abs(m.pureAlcoholMl - 35.88) < 1e-6);
    assert.ok(Math.abs(m.pureAlcoholGrams - 35.88 * 0.789) < 1e-6);
    assert.ok(Math.abs(m.alcoholCalories - 35.88 * 0.789 * 7) < 1e-5);
    assert.ok(Math.abs(m.mixerCalories - 126) < 1e-9);
    assert.ok(Math.abs(m.totalCalories - (m.alcoholCalories + 126)) < 1e-9);
    assert.ok(Math.abs(m.effectiveAbvPercent - 9.2) < 1e-6);
    assert.ok(Math.abs(m.standardDrinks - m.pureAlcoholGrams / 14) < 1e-9);
  });

  it('supports configurable standard drink definitions (14g, 10g, 8g)', () => {
    const grams = 14;
    assert.ok(Math.abs(calculateStandardDrinks(grams, 14) - 1.0) < 1e-9);
    assert.ok(Math.abs(calculateStandardDrinks(grams, 10) - 1.4) < 1e-9);
    assert.ok(Math.abs(calculateStandardDrinks(grams, 8) - 1.75) < 1e-9);
  });

  it('computes effective ABV and totals for multi-ingredient cocktails', () => {
    const result = calculateFromIngredients(
      [
        { name: 'Gin', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
        { name: 'Tonic Water', estimatedVolumeMl: 150, abvPercent: 0, mixerCalories: 51 },
      ],
      14
    );

    assert.equal(result.totalVolumeMl, 195);
    assert.ok(Math.abs(result.pureAlcoholMl - 18) < 1e-9);
    assert.ok(Math.abs(result.effectiveAbvPercent - (18 / 195) * 100) < 1e-6);
    assert.equal(result.mixerCalories, 51);
    assert.ok(Math.abs(result.totalCalories - (18 * 0.789 * 7 + 51)) < 1e-6);
  });

  it('guards against invalid, negative, zero, and >100% ABV inputs', () => {
    assert.equal(calculateEffectiveAbv(10, 0), 0);
    assert.equal(calculatePureAlcoholMl(-100, 40), 0);
    assert.equal(calculatePureAlcoholMl(100, 150), 100);
    assert.equal(calculateDrinkMetrics({
      volumeMlPerUnit: Number.NaN,
      abvPercent: -5,
      mixerCaloriesPerUnit: -10,
      quantity: -1,
    }).totalCalories, 0);
  });

  it('scales mixer calories proportionally and converts ml <-> oz cleanly', () => {
    assert.ok(Math.abs(scaleMixerCalories(60, 200, 300) - 90) < 1e-9);
    assert.equal(scaleMixerCalories(60, 0, 300), 0);
    assert.ok(Math.abs(ozToMl(mlToOz(500)) - 500) < 1e-6);
  });

  it('sums unrounded metrics without drift', () => {
    const a = calculateDrinkMetrics({ volumeMlPerUnit: 330, abvPercent: 5, mixerCaloriesPerUnit: 50, quantity: 1 });
    const b = calculateDrinkMetrics({ volumeMlPerUnit: 150, abvPercent: 13.5, mixerCaloriesPerUnit: 16, quantity: 1 });
    const sum = sumDrinkMetrics([a, b], 14);
    assert.ok(Math.abs(sum.pureAlcoholMl - (a.pureAlcoholMl + b.pureAlcoholMl)) < 1e-9);
    assert.ok(Math.abs(sum.totalCalories - (a.totalCalories + b.totalCalories)) < 1e-9);
  });
});

describe('dateUtils.ts & analytics.ts', () => {
  it('always starts Mon-Sun weeks on Monday regardless of anchor weekday', () => {
    // Sunday Dec 27, 2026
    const sunday = new Date(2026, 11, 27, 23, 59, 0, 0);
    const mon = startOfLocalWeekMonday(sunday);
    assert.equal(mon.getDay(), 1);
    assert.equal(mon.getFullYear(), 2026);
    assert.equal(mon.getMonth(), 11);
    assert.equal(mon.getDate(), 21);
  });

  it('handles midnight boundaries strictly as [startMs, endMs)', () => {
    const anchor = new Date(2026, 11, 30, 12, 0, 0, 0);
    const range = buildTimeRange(anchor, 'day', anchor);
    const startOfDay = new Date(2026, 11, 30, 0, 0, 0, 0).getTime();
    const justBeforeMidnight = new Date(2026, 11, 30, 23, 59, 59, 999).getTime();
    const nextMidnight = new Date(2026, 11, 31, 0, 0, 0, 0).getTime();

    assert.equal(findBucketIndex(range, startOfDay), 0);
    assert.equal(findBucketIndex(range, justBeforeMidnight), 5);
    assert.equal(findBucketIndex(range, nextMidnight), -1);
    assert.equal(findBucketIndex(range, startOfDay - 1), -1);
  });

  it('builds leap-year February month buckets accurately', () => {
    const feb2024 = new Date(2024, 1, 15, 12, 0, 0, 0);
    const range = buildTimeRange(feb2024, 'month', feb2024);
    assert.equal(range.buckets.length, 29);

    const nextMonth = shiftAnchorDate(feb2024, 'month', 1);
    assert.equal(nextMonth.getMonth(), 2);
  });

  it('produces identical totals across bucket rows and snapshot summary', () => {
    const anchor = new Date(2026, 11, 30, 12, 0, 0, 0);
    const week = buildTimeRange(anchor, 'week', anchor);
    const entries = [
      {
        id: '1',
        consumedAt: new Date(2026, 11, 28, 19, 30).getTime(), // Mon
        volumeMl: 500,
        abvPercent: 5.0,
        mixerCalories: 72,
        quantity: 2,
      },
      {
        id: '2',
        consumedAt: new Date(2026, 11, 30, 23, 55).getTime(), // Wed
        volumeMl: 60,
        abvPercent: 40.0,
        mixerCalories: 0,
        quantity: 1,
      },
      {
        id: '3',
        consumedAt: new Date(2026, 11, 27, 23, 59).getTime(), // Prev Sun — excluded
        volumeMl: 330,
        abvPercent: 5.0,
        mixerCalories: 50,
        quantity: 1,
      },
    ];

    const snap = buildAnalyticsSnapshot(entries, week, 14);
    assert.equal(snap.totalDrinkCount, 3);
    assert.equal(snap.activeBucketCount, 2);

    const rowPureSum = snap.rows.reduce((s, r) => s + r.metrics.pureAlcoholMl, 0);
    const rowKcalSum = snap.rows.reduce((s, r) => s + r.metrics.totalCalories, 0);
    const rowPctSum = snap.rows.reduce((s, r) => s + r.calorieSharePercent, 0);

    assert.ok(Math.abs(rowPureSum - snap.totals.pureAlcoholMl) < 1e-9);
    assert.ok(Math.abs(rowKcalSum - snap.totals.totalCalories) < 1e-9);
    assert.ok(Math.abs(rowPctSum - 100) < 1e-9);
  });
});
