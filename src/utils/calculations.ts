/**
 * Automatic alcohol & calorie calculation engine.
 *
 * Formulas:
 *   Pure Alcohol Volume (ml) = Total Drink Volume (ml) * (ABV% / 100)
 *   Pure Alcohol Mass (g)    = Pure Alcohol Volume (ml) * 0.789
 *   Alcohol Calories (kcal)  = Pure Alcohol Mass (g) * 7
 *   Total Calories (kcal)    = Alcohol Calories + Non-Alcoholic Mixer/Carb Calories
 *   Effective ABV%           = (Total Pure Alcohol ml / Total Drink ml) * 100
 *   Standard Drinks          = Pure Alcohol Mass (g) / Standard Drink Definition (g)
 */

export const ETHANOL_DENSITY_G_PER_ML = 0.789;
export const ALCOHOL_KCAL_PER_GRAM = 7;
export const ML_PER_FL_OZ = 29.5735295625;

export type VolumeUnit = 'ml' | 'oz';
export type StandardDrinkGrams = 8 | 10 | 14;

export interface IngredientInput {
  name: string;
  estimatedVolumeMl: number;
  abvPercent: number;
  mixerCalories: number;
}

export interface DrinkCalculationInput {
  volumeMlPerUnit: number;
  abvPercent: number;
  mixerCaloriesPerUnit: number;
  quantity?: number;
  standardDrinkGrams?: number;
}

export interface DrinkMetrics {
  totalVolumeMl: number;
  pureAlcoholMl: number;
  pureAlcoholGrams: number;
  effectiveAbvPercent: number;
  alcoholCalories: number;
  mixerCalories: number;
  totalCalories: number;
  standardDrinks: number;
}

function clampNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

function clampAbv(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

/**
 * Pure alcohol volume in milliliters.
 */
export function calculatePureAlcoholMl(totalVolumeMl: number, abvPercent: number): number {
  const vol = clampNonNegative(totalVolumeMl);
  const abv = clampAbv(abvPercent);
  return vol * (abv / 100);
}

/**
 * Pure alcohol mass in grams using ethanol density (0.789 g/ml).
 */
export function calculatePureAlcoholGrams(pureAlcoholMl: number): number {
  return clampNonNegative(pureAlcoholMl) * ETHANOL_DENSITY_G_PER_ML;
}

/**
 * Calories contributed solely by ethanol (7 kcal/g).
 */
export function calculateAlcoholCalories(pureAlcoholGrams: number): number {
  return clampNonNegative(pureAlcoholGrams) * ALCOHOL_KCAL_PER_GRAM;
}

/**
 * Effective ABV% for single or multi-ingredient drinks.
 */
export function calculateEffectiveAbv(totalPureAlcoholMl: number, totalVolumeMl: number): number {
  const vol = clampNonNegative(totalVolumeMl);
  if (vol <= 0) return 0;
  const pure = clampNonNegative(totalPureAlcoholMl);
  return clampAbv((pure / vol) * 100);
}

/**
 * Standard drinks based on configurable grams of pure alcohol (default 14g).
 */
export function calculateStandardDrinks(
  pureAlcoholGrams: number,
  standardDrinkGrams: number = 14
): number {
  const def = standardDrinkGrams > 0 && Number.isFinite(standardDrinkGrams) ? standardDrinkGrams : 14;
  return clampNonNegative(pureAlcoholGrams) / def;
}

/**
 * Compute all unrounded alcohol & calorie metrics for a drink entry.
 * Callers sum unrounded metrics across entries before rounding for display
 * to avoid rounding drift between charts and tables.
 */
export function calculateDrinkMetrics(input: DrinkCalculationInput): DrinkMetrics {
  const qty = input.quantity === undefined ? 1 : Math.max(0, Number.isFinite(input.quantity) ? input.quantity : 0);
  const stdGrams = input.standardDrinkGrams ?? 14;
  const unitVol = clampNonNegative(input.volumeMlPerUnit);
  const abv = clampAbv(input.abvPercent);
  const unitMixerKcal = clampNonNegative(input.mixerCaloriesPerUnit);

  const totalVolumeMl = unitVol * qty;
  const pureAlcoholMl = calculatePureAlcoholMl(totalVolumeMl, abv);
  const pureAlcoholGrams = calculatePureAlcoholGrams(pureAlcoholMl);
  const effectiveAbvPercent = calculateEffectiveAbv(pureAlcoholMl, totalVolumeMl);
  const alcoholCalories = calculateAlcoholCalories(pureAlcoholGrams);
  const mixerCalories = unitMixerKcal * qty;
  const totalCalories = alcoholCalories + mixerCalories;
  const standardDrinks = calculateStandardDrinks(pureAlcoholGrams, stdGrams);

  return {
    totalVolumeMl,
    pureAlcoholMl,
    pureAlcoholGrams,
    effectiveAbvPercent,
    alcoholCalories,
    mixerCalories,
    totalCalories,
    standardDrinks,
  };
}

/**
 * Aggregate metrics from a multi-ingredient recipe or AI vision scan.
 */
export function calculateFromIngredients(
  ingredients: IngredientInput[],
  standardDrinkGrams: number = 14
): DrinkMetrics {
  let totalVolumeMl = 0;
  let pureAlcoholMl = 0;
  let mixerCalories = 0;

  for (const item of ingredients) {
    const vol = clampNonNegative(item.estimatedVolumeMl);
    const abv = clampAbv(item.abvPercent);
    const mixer = clampNonNegative(item.mixerCalories);

    totalVolumeMl += vol;
    pureAlcoholMl += calculatePureAlcoholMl(vol, abv);
    mixerCalories += mixer;
  }

  const pureAlcoholGrams = calculatePureAlcoholGrams(pureAlcoholMl);
  const effectiveAbvPercent = calculateEffectiveAbv(pureAlcoholMl, totalVolumeMl);
  const alcoholCalories = calculateAlcoholCalories(pureAlcoholGrams);
  const totalCalories = alcoholCalories + mixerCalories;
  const standardDrinks = calculateStandardDrinks(pureAlcoholGrams, standardDrinkGrams);

  return {
    totalVolumeMl,
    pureAlcoholMl,
    pureAlcoholGrams,
    effectiveAbvPercent,
    alcoholCalories,
    mixerCalories,
    totalCalories,
    standardDrinks,
  };
}

/**
 * Scale non-alcoholic mixer/carb calories proportionally when serving volume changes.
 */
export function scaleMixerCalories(
  baseMixerCalories: number,
  baseVolumeMl: number,
  targetVolumeMl: number
): number {
  const baseVol = clampNonNegative(baseVolumeMl);
  const baseKcal = clampNonNegative(baseMixerCalories);
  const targetVol = clampNonNegative(targetVolumeMl);
  if (baseVol <= 0 || baseKcal <= 0 || targetVol <= 0) return 0;
  return baseKcal * (targetVol / baseVol);
}

/**
 * Sum unrounded DrinkMetrics safely.
 */
export function sumDrinkMetrics(items: DrinkMetrics[], standardDrinkGrams: number = 14): DrinkMetrics {
  let totalVolumeMl = 0;
  let pureAlcoholMl = 0;
  let mixerCalories = 0;

  for (const m of items) {
    totalVolumeMl += clampNonNegative(m.totalVolumeMl);
    pureAlcoholMl += clampNonNegative(m.pureAlcoholMl);
    mixerCalories += clampNonNegative(m.mixerCalories);
  }

  const pureAlcoholGrams = calculatePureAlcoholGrams(pureAlcoholMl);
  const alcoholCalories = calculateAlcoholCalories(pureAlcoholGrams);
  const totalCalories = alcoholCalories + mixerCalories;
  const effectiveAbvPercent = calculateEffectiveAbv(pureAlcoholMl, totalVolumeMl);
  const standardDrinks = calculateStandardDrinks(pureAlcoholGrams, standardDrinkGrams);

  return {
    totalVolumeMl,
    pureAlcoholMl,
    pureAlcoholGrams,
    effectiveAbvPercent,
    alcoholCalories,
    mixerCalories,
    totalCalories,
    standardDrinks,
  };
}

export function mlToOz(ml: number): number {
  return clampNonNegative(ml) / ML_PER_FL_OZ;
}

export function ozToMl(oz: number): number {
  return clampNonNegative(oz) * ML_PER_FL_OZ;
}

export function formatVolume(ml: number, unit: VolumeUnit = 'ml', decimals?: number): string {
  const safeMl = clampNonNegative(ml);
  if (unit === 'oz') {
    const oz = mlToOz(safeMl);
    const digits = decimals ?? (oz < 10 ? 2 : 1);
    return `${oz.toFixed(digits)} oz`;
  }
  const digits = decimals ?? (safeMl % 1 === 0 || safeMl >= 100 ? 0 : 1);
  return `${safeMl.toFixed(digits)} ml`;
}

export function formatVolumeValue(ml: number, unit: VolumeUnit = 'ml', decimals?: number): string {
  const safeMl = clampNonNegative(ml);
  if (unit === 'oz') {
    const oz = mlToOz(safeMl);
    const digits = decimals ?? (oz < 10 ? 1 : 1);
    return oz.toFixed(digits);
  }
  const digits = decimals ?? (safeMl >= 100 ? 0 : 1);
  return safeMl.toFixed(digits);
}

export function formatKcal(kcal: number): string {
  return `${Math.round(clampNonNegative(kcal))}`;
}

export function formatPercent(part: number, total: number, decimals: number = 1): string {
  if (!Number.isFinite(total) || total <= 0) return '0%';
  return `${((clampNonNegative(part) / total) * 100).toFixed(decimals)}%`;
}

export function formatStdDrinks(value: number): string {
  const safe = clampNonNegative(value);
  return safe >= 100 ? safe.toFixed(0) : safe.toFixed(safe < 10 ? 2 : 1);
}
