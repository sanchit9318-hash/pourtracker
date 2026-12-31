import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { DrinkCategory } from '../db/seedDrinks';
import { COLORS, RADIUS } from '../utils/theme';

interface DrinkIconProps {
  category: DrinkCategory;
  size?: number;
}

const META: Record<
  DrinkCategory,
  {
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    color: string;
    bg: string;
    border: string;
  }
> = {
  spirit: {
    icon: 'liquor',
    color: COLORS.alcohol,
    bg: COLORS.alcoholDim,
    border: COLORS.alcoholBorder,
  },
  beer: {
    icon: 'glass-mug-variant',
    color: COLORS.liquid,
    bg: COLORS.liquidDim,
    border: COLORS.liquidBorder,
  },
  wine: {
    icon: 'glass-wine',
    color: COLORS.calories,
    bg: COLORS.caloriesDim,
    border: COLORS.caloriesBorder,
  },
  cocktail: {
    icon: 'glass-cocktail',
    color: COLORS.alcohol,
    bg: COLORS.cardElevated,
    border: COLORS.borderStrong,
  },
};

export function DrinkIcon({ category, size = 38 }: DrinkIconProps) {
  const cfg = META[category] ?? META.cocktail;
  return (
    <View
      style={[
        styles.box,
        {
          width: size,
          height: size,
          borderRadius: RADIUS.sm,
          backgroundColor: cfg.bg,
          borderColor: cfg.border,
        },
      ]}
    >
      <MaterialCommunityIcons name={cfg.icon} size={Math.round(size * 0.54)} color={cfg.color} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
