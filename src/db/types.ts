import type { DrinkCategory, DrinkIngredient, ServingPreset } from './seedDrinks';
import type { StandardDrinkGrams, VolumeUnit } from '../utils/calculations';

export interface DrinkRecord {
  id: string;
  name: string;
  category: DrinkCategory;
  defaultVolumeMl: number;
  defaultAbvPercent: number;
  mixerCaloriesPerServing: number;
  servingPresets: ServingPreset[];
  ingredients: DrinkIngredient[];
  aliases: string;
  isCustom: boolean;
  createdAt: number;
  lastUsedAt: number | null;
  useCount: number;
}

export interface DrinkLogRecord {
  id: string;
  drinkId: string | null;
  drinkName: string;
  category: DrinkCategory;
  volumeMl: number; // per unit
  abvPercent: number; // effective ABV%
  mixerCalories: number; // per unit
  quantity: number;
  note: string;
  consumedAt: number; // UTC epoch ms
  isSample: boolean;
  createdAt: number;
}

export interface AppSettings {
  volumeUnit: VolumeUnit;
  standardDrinkGrams: StandardDrinkGrams;
}

export const DEFAULT_SETTINGS: AppSettings = {
  volumeUnit: 'ml',
  standardDrinkGrams: 14,
};

export interface CreateDrinkInput {
  name: string;
  category: DrinkCategory;
  defaultVolumeMl: number;
  defaultAbvPercent: number;
  mixerCaloriesPerServing: number;
  servingPresets?: ServingPreset[];
  ingredients?: DrinkIngredient[];
  aliases?: string;
}

export interface CreateLogInput {
  drinkId: string | null;
  drinkName: string;
  category: DrinkCategory;
  volumeMl: number;
  abvPercent: number;
  mixerCalories: number;
  quantity: number;
  note?: string;
  consumedAt: number;
  isSample?: boolean;
}

export interface UpdateLogInput {
  id: string;
  drinkName: string;
  category: DrinkCategory;
  volumeMl: number;
  abvPercent: number;
  mixerCalories: number;
  quantity: number;
  note: string;
  consumedAt: number;
}

export type BarcodeSource = 'open_food_facts' | 'user_verified' | 'gemini_vision';

export interface BarcodeCacheRecord {
  barcode: string;
  drinkName: string;
  defaultVolumeMl: number;
  abvPercent: number;
  mixerKcalPer100ml: number;
  imageUrl: string | null;
  rawSource: BarcodeSource;
  updatedAt: string;
}
