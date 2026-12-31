import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { DrinkRecord } from '../db/types';
import { formatVolume, type VolumeUnit } from '../utils/calculations';
import { triggerLightHaptic } from '../services/haptics';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TOUCH_TARGET } from '../utils/theme';

interface RecentFrequentStripProps {
  drinks: DrinkRecord[];
  volumeUnit: VolumeUnit;
  onSelect: (drink: DrinkRecord) => void;
  title?: string;
}

export function RecentFrequentStrip({
  drinks,
  volumeUnit,
  onSelect,
  title = 'RECENT & FREQUENT',
}: RecentFrequentStripProps) {
  if (drinks.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {drinks.map((drink) => (
          <Pressable
            key={drink.id}
            accessibilityRole="button"
            accessibilityLabel={`Log ${drink.name}`}
            onPress={() => {
              triggerLightHaptic();
              onSelect(drink);
            }}
            style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
          >
            <Text style={styles.chipName} numberOfLines={1}>
              {drink.name}
            </Text>
            <Text style={styles.chipMeta} numberOfLines={1}>
              {formatVolume(drink.defaultVolumeMl, volumeUnit, 0)} · {drink.defaultAbvPercent}%
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: SPACING.sm,
  },
  heading: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },
  row: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  chip: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    minHeight: TOUCH_TARGET,
    justifyContent: 'center',
  },
  chipPressed: {
    backgroundColor: COLORS.chipActive,
    borderColor: COLORS.alcoholBorder,
  },
  chipName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  chipMeta: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
});
