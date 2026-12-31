import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TABULAR_NUMS } from '../utils/theme';

interface KpiCardProps {
  label: string;
  value: string;
  unit?: string;
  subtitle?: string;
  accentColor?: string;
  compact?: boolean;
  style?: ViewStyle;
}

export function KpiCard({
  label,
  value,
  unit,
  subtitle,
  accentColor = COLORS.textPrimary,
  compact = false,
  style,
}: KpiCardProps) {
  return (
    <View style={[styles.card, compact && styles.cardCompact, style]}>
      <View style={styles.labelRow}>
        <View style={[styles.dot, { backgroundColor: accentColor }]} />
        <Text style={[styles.label, compact && styles.labelCompact]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View style={styles.valueRow}>
        <Text
          style={[
            styles.value,
            compact && styles.valueCompact,
            { color: accentColor },
            TABULAR_NUMS,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {value}
        </Text>
        {unit ? (
          <Text style={[styles.unit, compact && styles.unitCompact]} numberOfLines={1}>
            {unit}
          </Text>
        ) : null}
      </View>
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    minWidth: 0,
  },
  cardCompact: {
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '500',
    flexShrink: 1,
  },
  labelCompact: {
    fontSize: 11,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  value: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  valueCompact: {
    fontSize: 19,
  },
  unit: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  unitCompact: {
    fontSize: 11,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
});
