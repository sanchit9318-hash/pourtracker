import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AnalyticsSnapshot } from '../utils/analytics';
import {
  formatKcal,
  formatPercent,
  formatStdDrinks,
  formatVolumeValue,
  type VolumeUnit,
} from '../utils/calculations';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TABULAR_NUMS } from '../utils/theme';

const ROW_H = 42;
const HEADER_H = 44;
const PERIOD_COL_W = 86;

interface AlcoholTableProps {
  snapshot: AnalyticsSnapshot;
  volumeUnit: VolumeUnit;
}

export function AlcoholVolumeTable({ snapshot, volumeUnit }: AlcoholTableProps) {
  const unitLabel = volumeUnit;
  const activeAvg = snapshot.avgPerActiveBucket;
  const avgDrinks =
    snapshot.activeBucketCount > 0
      ? snapshot.totalDrinkCount / snapshot.activeBucketCount
      : 0;

  return (
    <View style={styles.card}>
      <View style={styles.tableHeaderMeta}>
        <Text style={styles.tableTitle}>Alcohol Volume Table</Text>
        <Text style={styles.tableHint}>Swipe right for all columns →</Text>
      </View>

      <View style={styles.tableContainer}>
        {/* Sticky left column */}
        <View style={styles.stickyCol}>
          <View style={[styles.headerCell, styles.stickyHeaderCell]}>
            <Text style={styles.headerText}>Period</Text>
          </View>
          {snapshot.rows.map((row, idx) => (
            <View
              key={row.key}
              style={[
                styles.bodyCell,
                styles.stickyCell,
                idx % 2 === 1 && styles.altRow,
              ]}
            >
              <Text
                style={[styles.periodText, row.drinkCount > 0 && styles.periodActive]}
                numberOfLines={1}
              >
                {row.tableLabel}
              </Text>
            </View>
          ))}
          <View style={[styles.bodyCell, styles.stickyCell, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total</Text>
          </View>
          <View style={[styles.bodyCell, styles.stickyCell, styles.avgRow]}>
            <Text style={styles.avgLabel} numberOfLines={1}>
              Avg/active
            </Text>
          </View>
        </View>

        {/* Horizontally scrollable data columns */}
        <ScrollView horizontal showsHorizontalScrollIndicator={true}>
          <View>
            <View style={styles.scrollRow}>
              <View style={[styles.headerCell, { width: 68 }]}>
                <Text style={[styles.headerText, styles.numAlign]}>Drink(s)</Text>
              </View>
              <View style={[styles.headerCell, { width: 88 }]}>
                <Text style={[styles.headerText, styles.numAlign]}>
                  Liquid ({unitLabel})
                </Text>
              </View>
              <View style={[styles.headerCell, { width: 98 }]}>
                <Text style={[styles.headerText, styles.numAlign]}>
                  Pure Alc ({unitLabel})
                </Text>
              </View>
              <View style={[styles.headerCell, { width: 82 }]}>
                <Text style={[styles.headerText, styles.numAlign]}>Std Drinks</Text>
              </View>
            </View>

            {snapshot.rows.map((row, idx) => {
              const hasData = row.drinkCount > 0;
              return (
                <View
                  key={row.key}
                  style={[styles.scrollRow, idx % 2 === 1 && styles.altRow]}
                >
                  <View style={[styles.bodyCell, { width: 68 }]}>
                    <Text
                      style={[
                        styles.cellText,
                        styles.numAlign,
                        TABULAR_NUMS,
                        !hasData && styles.mutedZero,
                      ]}
                    >
                      {hasData ? String(row.drinkCount) : '–'}
                    </Text>
                  </View>
                  <View style={[styles.bodyCell, { width: 88 }]}>
                    <Text
                      style={[
                        styles.cellText,
                        styles.numAlign,
                        TABULAR_NUMS,
                        hasData ? { color: COLORS.liquid } : styles.mutedZero,
                      ]}
                    >
                      {hasData
                        ? formatVolumeValue(row.metrics.totalVolumeMl, volumeUnit, volumeUnit === 'oz' ? 1 : 0)
                        : '–'}
                    </Text>
                  </View>
                  <View style={[styles.bodyCell, { width: 98 }]}>
                    <Text
                      style={[
                        styles.cellText,
                        styles.numAlign,
                        TABULAR_NUMS,
                        hasData
                          ? { color: COLORS.alcohol, fontWeight: '600' }
                          : styles.mutedZero,
                      ]}
                    >
                      {hasData
                        ? formatVolumeValue(row.metrics.pureAlcoholMl, volumeUnit)
                        : '–'}
                    </Text>
                  </View>
                  <View style={[styles.bodyCell, { width: 82 }]}>
                    <Text
                      style={[
                        styles.cellText,
                        styles.numAlign,
                        TABULAR_NUMS,
                        !hasData && styles.mutedZero,
                      ]}
                    >
                      {hasData ? formatStdDrinks(row.metrics.standardDrinks) : '–'}
                    </Text>
                  </View>
                </View>
              );
            })}

            {/* Totals Row */}
            <View style={[styles.scrollRow, styles.totalRow]}>
              <View style={[styles.bodyCell, { width: 68 }]}>
                <Text style={[styles.totalValue, styles.numAlign, TABULAR_NUMS]}>
                  {snapshot.totalDrinkCount}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 88 }]}>
                <Text
                  style={[
                    styles.totalValue,
                    styles.numAlign,
                    TABULAR_NUMS,
                    { color: COLORS.liquid },
                  ]}
                >
                  {formatVolumeValue(snapshot.totals.totalVolumeMl, volumeUnit, volumeUnit === 'oz' ? 1 : 0)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 98 }]}>
                <Text
                  style={[
                    styles.totalValue,
                    styles.numAlign,
                    TABULAR_NUMS,
                    { color: COLORS.alcohol },
                  ]}
                >
                  {formatVolumeValue(snapshot.totals.pureAlcoholMl, volumeUnit)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 82 }]}>
                <Text style={[styles.totalValue, styles.numAlign, TABULAR_NUMS]}>
                  {formatStdDrinks(snapshot.totals.standardDrinks)}
                </Text>
              </View>
            </View>

            {/* Avg/active Row */}
            <View style={[styles.scrollRow, styles.avgRow]}>
              <View style={[styles.bodyCell, { width: 68 }]}>
                <Text style={[styles.avgValue, styles.numAlign, TABULAR_NUMS]}>
                  {avgDrinks.toFixed(1)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 88 }]}>
                <Text style={[styles.avgValue, styles.numAlign, TABULAR_NUMS]}>
                  {formatVolumeValue(activeAvg.totalVolumeMl, volumeUnit, volumeUnit === 'oz' ? 1 : 0)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 98 }]}>
                <Text style={[styles.avgValue, styles.numAlign, TABULAR_NUMS]}>
                  {formatVolumeValue(activeAvg.pureAlcoholMl, volumeUnit)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 82 }]}>
                <Text style={[styles.avgValue, styles.numAlign, TABULAR_NUMS]}>
                  {formatStdDrinks(activeAvg.standardDrinks)}
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

export function CaloriesTable({ snapshot }: { snapshot: AnalyticsSnapshot }) {
  const activeAvg = snapshot.avgPerActiveBucket;
  const totalKcal = snapshot.totals.totalCalories;

  return (
    <View style={styles.card}>
      <View style={styles.tableHeaderMeta}>
        <Text style={styles.tableTitle}>Calories Breakdown Table</Text>
        <Text style={styles.tableHint}>Swipe right for all columns →</Text>
      </View>

      <View style={styles.tableContainer}>
        {/* Sticky left column */}
        <View style={styles.stickyCol}>
          <View style={[styles.headerCell, styles.stickyHeaderCell]}>
            <Text style={styles.headerText}>Period</Text>
          </View>
          {snapshot.rows.map((row, idx) => (
            <View
              key={row.key}
              style={[
                styles.bodyCell,
                styles.stickyCell,
                idx % 2 === 1 && styles.altRow,
              ]}
            >
              <Text
                style={[styles.periodText, row.drinkCount > 0 && styles.periodActive]}
                numberOfLines={1}
              >
                {row.tableLabel}
              </Text>
            </View>
          ))}
          <View style={[styles.bodyCell, styles.stickyCell, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total</Text>
          </View>
          <View style={[styles.bodyCell, styles.stickyCell, styles.avgRow]}>
            <Text style={styles.avgLabel} numberOfLines={1}>
              Avg/active
            </Text>
          </View>
        </View>

        {/* Scrollable columns */}
        <ScrollView horizontal showsHorizontalScrollIndicator={true}>
          <View>
            <View style={styles.scrollRow}>
              <View style={[styles.headerCell, { width: 92 }]}>
                <Text style={[styles.headerText, styles.numAlign]}>Alcohol kcal</Text>
              </View>
              <View style={[styles.headerCell, { width: 98 }]}>
                <Text style={[styles.headerText, styles.numAlign]}>Mixer/Carb</Text>
              </View>
              <View style={[styles.headerCell, { width: 86 }]}>
                <Text style={[styles.headerText, styles.numAlign]}>Total kcal</Text>
              </View>
              <View style={[styles.headerCell, { width: 78 }]}>
                <Text style={[styles.headerText, styles.numAlign]}>% of Total</Text>
              </View>
            </View>

            {snapshot.rows.map((row, idx) => {
              const hasData = row.drinkCount > 0;
              return (
                <View
                  key={row.key}
                  style={[styles.scrollRow, idx % 2 === 1 && styles.altRow]}
                >
                  <View style={[styles.bodyCell, { width: 92 }]}>
                    <Text
                      style={[
                        styles.cellText,
                        styles.numAlign,
                        TABULAR_NUMS,
                        hasData ? { color: COLORS.alcohol } : styles.mutedZero,
                      ]}
                    >
                      {hasData ? formatKcal(row.metrics.alcoholCalories) : '–'}
                    </Text>
                  </View>
                  <View style={[styles.bodyCell, { width: 98 }]}>
                    <Text
                      style={[
                        styles.cellText,
                        styles.numAlign,
                        TABULAR_NUMS,
                        hasData ? { color: COLORS.calories } : styles.mutedZero,
                      ]}
                    >
                      {hasData ? formatKcal(row.metrics.mixerCalories) : '–'}
                    </Text>
                  </View>
                  <View style={[styles.bodyCell, { width: 86 }]}>
                    <Text
                      style={[
                        styles.cellText,
                        styles.numAlign,
                        TABULAR_NUMS,
                        hasData
                          ? { color: COLORS.textPrimary, fontWeight: '600' }
                          : styles.mutedZero,
                      ]}
                    >
                      {hasData ? formatKcal(row.metrics.totalCalories) : '–'}
                    </Text>
                  </View>
                  <View style={[styles.bodyCell, { width: 78 }]}>
                    <Text
                      style={[
                        styles.cellText,
                        styles.numAlign,
                        TABULAR_NUMS,
                        !hasData && styles.mutedZero,
                      ]}
                    >
                      {hasData ? formatPercent(row.metrics.totalCalories, totalKcal) : '–'}
                    </Text>
                  </View>
                </View>
              );
            })}

            {/* Totals */}
            <View style={[styles.scrollRow, styles.totalRow]}>
              <View style={[styles.bodyCell, { width: 92 }]}>
                <Text
                  style={[
                    styles.totalValue,
                    styles.numAlign,
                    TABULAR_NUMS,
                    { color: COLORS.alcohol },
                  ]}
                >
                  {formatKcal(snapshot.totals.alcoholCalories)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 98 }]}>
                <Text
                  style={[
                    styles.totalValue,
                    styles.numAlign,
                    TABULAR_NUMS,
                    { color: COLORS.calories },
                  ]}
                >
                  {formatKcal(snapshot.totals.mixerCalories)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 86 }]}>
                <Text style={[styles.totalValue, styles.numAlign, TABULAR_NUMS]}>
                  {formatKcal(snapshot.totals.totalCalories)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 78 }]}>
                <Text style={[styles.totalValue, styles.numAlign, TABULAR_NUMS]}>
                  {totalKcal > 0 ? '100%' : '0%'}
                </Text>
              </View>
            </View>

            {/* Avg/active */}
            <View style={[styles.scrollRow, styles.avgRow]}>
              <View style={[styles.bodyCell, { width: 92 }]}>
                <Text style={[styles.avgValue, styles.numAlign, TABULAR_NUMS]}>
                  {formatKcal(activeAvg.alcoholCalories)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 98 }]}>
                <Text style={[styles.avgValue, styles.numAlign, TABULAR_NUMS]}>
                  {formatKcal(activeAvg.mixerCalories)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 86 }]}>
                <Text style={[styles.avgValue, styles.numAlign, TABULAR_NUMS]}>
                  {formatKcal(activeAvg.totalCalories)}
                </Text>
              </View>
              <View style={[styles.bodyCell, { width: 78 }]}>
                <Text style={[styles.avgValue, styles.numAlign, TABULAR_NUMS]}>
                  {snapshot.activeBucketCount > 0
                    ? `${(100 / snapshot.activeBucketCount).toFixed(1)}%`
                    : '–'}
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  tableHeaderMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tableTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  tableHint: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  tableContainer: {
    flexDirection: 'row',
  },
  stickyCol: {
    width: PERIOD_COL_W,
    borderRightWidth: 1,
    borderRightColor: COLORS.borderStrong,
    backgroundColor: COLORS.card,
  },
  scrollRow: {
    flexDirection: 'row',
  },
  headerCell: {
    height: HEADER_H,
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm + 2,
    backgroundColor: COLORS.cardElevated,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderStrong,
  },
  stickyHeaderCell: {
    width: PERIOD_COL_W,
  },
  headerText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  bodyCell: {
    height: ROW_H,
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  stickyCell: {
    width: PERIOD_COL_W,
  },
  altRow: {
    backgroundColor: '#070707',
  },
  periodText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
    fontWeight: '500',
  },
  periodActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  cellText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
  },
  mutedZero: {
    color: '#4B5563',
  },
  numAlign: {
    textAlign: 'right',
  },
  totalRow: {
    backgroundColor: COLORS.cardElevated,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderStrong,
  },
  totalLabel: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  totalValue: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  avgRow: {
    backgroundColor: '#0A0A0A',
  },
  avgLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  avgValue: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '500',
  },
});
