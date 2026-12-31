/**
 * True AMOLED Black design tokens tuned for the Samsung Galaxy S23
 * (6.1-inch, ~19.5:9 portrait, ~360x780 dp baseline, 120Hz OLED).
 * Zero drop shadows and pure #000000 canvas to power off OLED pixels.
 */
export const COLORS = {
  // Surfaces
  bg: '#000000',
  card: '#0D0D0D',
  cardElevated: '#141414',
  chip: '#1A1A1A',
  chipActive: '#262626',

  // Hairline borders
  border: '#222222',
  borderSubtle: '#191919',
  borderStrong: '#333333',

  // Typography
  textPrimary: '#FFFFFF',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  textInverse: '#000000',

  // High-contrast metric accents
  alcohol: '#F59E0B', // Amber Gold — pure alcohol volume & alcohol kcal
  alcoholDim: 'rgba(245, 158, 11, 0.14)',
  alcoholBorder: 'rgba(245, 158, 11, 0.38)',

  liquid: '#06B6D4', // Cyan — total liquid volume
  liquidDim: 'rgba(6, 182, 212, 0.14)',
  liquidBorder: 'rgba(6, 182, 212, 0.38)',

  calories: '#FB7185', // Coral — total calories & mixer/carb kcal
  caloriesDim: 'rgba(251, 113, 133, 0.14)',
  caloriesBorder: 'rgba(251, 113, 133, 0.38)',

  // Semantic states
  success: '#10B981',
  successDim: 'rgba(16, 185, 129, 0.14)',
  danger: '#EF4444',
  dangerDim: 'rgba(239, 68, 68, 0.14)',
  dangerBorder: 'rgba(239, 68, 68, 0.38)',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADIUS = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  pill: 999,
} as const;

export const TOUCH_TARGET = 48;

export const TAB_BAR_HEIGHT = 64;

export const FONT_SIZE = {
  xs: 11,
  sm: 12,
  base: 14,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 26,
  hero: 32,
} as const;

export const TABULAR_NUMS = {
  fontVariant: ['tabular-nums' as const],
};
