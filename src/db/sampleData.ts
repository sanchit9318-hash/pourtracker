import type { CreateLogInput } from './types';

/**
 * Generates realistic sample logs spread across the past ~10 months (including today,
 * this week, this month, and earlier months) so every Analytics timeframe
 * (Day / Week / Month / Year) can be previewed cleanly.
 * Tagged with isSample: true so "Clear Sample Data" removes only sample entries.
 */
export function buildSampleLogInputs(now: Date = new Date()): CreateLogInput[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  const at = (daysAgo: number, hour: number, minute: number): number => {
    const safeHour = Math.min(hour, daysAgo === 0 ? Math.max(0, now.getHours() - 1) : hour);
    return new Date(y, m, d - daysAgo, safeHour, minute, 0, 0).getTime();
  };

  const samples: CreateLogInput[] = [
    // Today (if early morning, clamp keeps it within today)
    {
      drinkId: 'seed-gin-tonic',
      drinkName: 'Gin & Tonic',
      category: 'cocktail',
      volumeMl: 195,
      abvPercent: 9.2,
      mixerCalories: 51,
      quantity: 1,
      note: 'Cubed ice, lime twist',
      consumedAt: at(0, 19, 30),
      isSample: true,
    },
    {
      drinkId: 'seed-lager',
      drinkName: 'Lager',
      category: 'beer',
      volumeMl: 500,
      abvPercent: 4.8,
      mixerCalories: 72,
      quantity: 1,
      note: 'Chilled pint',
      consumedAt: at(0, 13, 15),
      isSample: true,
    },
    // Recent week
    {
      drinkId: 'seed-whiskey-coke',
      drinkName: 'Whiskey & Coke',
      category: 'cocktail',
      volumeMl: 195,
      abvPercent: 9.2,
      mixerCalories: 63,
      quantity: 2,
      note: 'Tall glass, regular ice',
      consumedAt: at(1, 21, 10),
      isSample: true,
    },
    {
      drinkId: 'seed-red-wine',
      drinkName: 'Red Wine',
      category: 'wine',
      volumeMl: 150,
      abvPercent: 13.5,
      mixerCalories: 16,
      quantity: 1,
      note: 'Dinner pairing',
      consumedAt: at(2, 20, 0),
      isSample: true,
    },
    {
      drinkId: 'seed-ipa',
      drinkName: 'IPA',
      category: 'beer',
      volumeMl: 440,
      abvPercent: 6.5,
      mixerCalories: 90,
      quantity: 1,
      note: 'Craft hazy can',
      consumedAt: at(3, 18, 45),
      isSample: true,
    },
    {
      drinkId: 'seed-old-fashioned',
      drinkName: 'Old Fashioned',
      category: 'cocktail',
      volumeMl: 90,
      abvPercent: 26.7,
      mixerCalories: 24,
      quantity: 1,
      note: 'Large clear cube, light dilution',
      consumedAt: at(4, 22, 15),
      isSample: true,
    },
    {
      drinkId: 'seed-beer',
      drinkName: 'Beer',
      category: 'beer',
      volumeMl: 330,
      abvPercent: 5.0,
      mixerCalories: 50,
      quantity: 2,
      note: '',
      consumedAt: at(5, 19, 0),
      isSample: true,
    },
    {
      drinkId: 'seed-mojito',
      drinkName: 'Mojito',
      category: 'cocktail',
      volumeMl: 200,
      abvPercent: 9.0,
      mixerCalories: 65,
      quantity: 1,
      note: 'Crushed ice',
      consumedAt: at(6, 17, 30),
      isSample: true,
    },
    // Earlier this month
    {
      drinkId: 'seed-whiskey',
      drinkName: 'Whiskey',
      category: 'spirit',
      volumeMl: 60,
      abvPercent: 40.0,
      mixerCalories: 0,
      quantity: 1,
      note: 'Double pour, splash of water',
      consumedAt: at(9, 21, 30),
      isSample: true,
    },
    {
      drinkId: 'seed-negroni',
      drinkName: 'Negroni',
      category: 'cocktail',
      volumeMl: 90,
      abvPercent: 24.0,
      mixerCalories: 60,
      quantity: 1,
      note: 'Orange peel',
      consumedAt: at(12, 20, 20),
      isSample: true,
    },
    {
      drinkId: 'seed-stout',
      drinkName: 'Stout',
      category: 'beer',
      volumeMl: 440,
      abvPercent: 4.2,
      mixerCalories: 64,
      quantity: 2,
      note: '',
      consumedAt: at(15, 19, 50),
      isSample: true,
    },
    {
      drinkId: 'seed-white-wine',
      drinkName: 'White Wine',
      category: 'wine',
      volumeMl: 150,
      abvPercent: 12.0,
      mixerCalories: 16,
      quantity: 2,
      note: '',
      consumedAt: at(19, 20, 15),
      isSample: true,
    },
    {
      drinkId: 'seed-espresso-martini',
      drinkName: 'Espresso Martini',
      category: 'cocktail',
      volumeMl: 110,
      abvPercent: 18.2,
      mixerCalories: 72,
      quantity: 1,
      note: '',
      consumedAt: at(23, 22, 0),
      isSample: true,
    },
    {
      drinkId: 'seed-margarita',
      drinkName: 'Margarita',
      category: 'cocktail',
      volumeMl: 120,
      abvPercent: 21.7,
      mixerCalories: 56,
      quantity: 2,
      note: 'On the rocks, salt rim',
      consumedAt: at(26, 21, 0),
      isSample: true,
    },
  ];

  // Spread across earlier months of the current year for rich Year analytics
  const yearlyBlueprints: Array<{ monthOffset: number; day: number; hour: number; item: Omit<CreateLogInput, 'consumedAt' | 'isSample'> }> = [
    {
      monthOffset: 1,
      day: 8,
      hour: 20,
      item: { drinkId: 'seed-lager', drinkName: 'Lager', category: 'beer', volumeMl: 500, abvPercent: 4.8, mixerCalories: 72, quantity: 2, note: '' },
    },
    {
      monthOffset: 1,
      day: 19,
      hour: 21,
      item: { drinkId: 'seed-whiskey', drinkName: 'Whiskey', category: 'spirit', volumeMl: 45, abvPercent: 40, mixerCalories: 0, quantity: 2, note: 'Neat' },
    },
    {
      monthOffset: 2,
      day: 6,
      hour: 19,
      item: { drinkId: 'seed-red-wine', drinkName: 'Red Wine', category: 'wine', volumeMl: 150, abvPercent: 13.5, mixerCalories: 16, quantity: 2, note: '' },
    },
    {
      monthOffset: 2,
      day: 21,
      hour: 22,
      item: { drinkId: 'seed-aperol-spritz', drinkName: 'Aperol Spritz', category: 'cocktail', volumeMl: 160, abvPercent: 11, mixerCalories: 60, quantity: 2, note: '' },
    },
    {
      monthOffset: 3,
      day: 12,
      hour: 20,
      item: { drinkId: 'seed-moscow-mule', drinkName: 'Moscow Mule', category: 'cocktail', volumeMl: 180, abvPercent: 10, mixerCalories: 58, quantity: 2, note: '' },
    },
    {
      monthOffset: 4,
      day: 14,
      hour: 19,
      item: { drinkId: 'seed-ipa', drinkName: 'IPA', category: 'beer', volumeMl: 330, abvPercent: 6.5, mixerCalories: 68, quantity: 2, note: '' },
    },
    {
      monthOffset: 5,
      day: 10,
      hour: 21,
      item: { drinkId: 'seed-gin-tonic', drinkName: 'Gin & Tonic', category: 'cocktail', volumeMl: 195, abvPercent: 9.2, mixerCalories: 51, quantity: 3, note: '' },
    },
    {
      monthOffset: 6,
      day: 18,
      hour: 20,
      item: { drinkId: 'seed-manhattan', drinkName: 'Manhattan', category: 'cocktail', volumeMl: 90, abvPercent: 28, mixerCalories: 38, quantity: 1, note: 'Up' },
    },
    {
      monthOffset: 7,
      day: 9,
      hour: 18,
      item: { drinkId: 'seed-cider', drinkName: 'Cider', category: 'beer', volumeMl: 330, abvPercent: 5, mixerCalories: 78, quantity: 2, note: '' },
    },
  ];

  for (const bp of yearlyBlueprints) {
    const targetMonth = m - bp.monthOffset;
    const targetDate = new Date(y, targetMonth, bp.day, bp.hour, 15, 0, 0);
    // Keep strictly within current year if possible (otherwise still valid history)
    samples.push({
      ...bp.item,
      consumedAt: targetDate.getTime(),
      isSample: true,
    });
  }

  return samples;
}
