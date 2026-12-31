import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import type { AnalyticsSnapshot } from '../utils/analytics';
import {
  formatKcal,
  formatStdDrinks,
  formatVolume,
  formatVolumeValue,
  mlToOz,
  type VolumeUnit,
} from '../utils/calculations';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TABULAR_NUMS } from '../utils/theme';

interface ChartProps {
  snapshot: AnalyticsSnapshot;
  volumeUnit: VolumeUnit;
  standardDrinkGrams: number;
}

function niceCeil(value: number): number {
  if (value <= 0) return 10;
  if (value <= 10) return Math.ceil(value / 2) * 2;
  if (value <= 50) return Math.ceil(value / 10) * 10;
  if (value <= 200) return Math.ceil(value / 50) * 50;
  if (value <= 600) return Math.ceil(value / 100) * 100;
  if (value <= 2000) return Math.ceil(value / 250) * 250;
  return Math.ceil(value / 500) * 500;
}

function computeBarGeometry(containerWidth: number, count: number): {
  barWidth: number;
  spacing: number;
  initialSpacing: number;
  endSpacing: number;
  disableScroll: boolean;
} {
  const yAxisWidth = 42;
  const available = Math.max(220, containerWidth - yAxisWidth - 16);
  const safeCount = Math.max(1, count);

  if (safeCount <= 7) {
    const slot = available / safeCount;
    const barWidth = Math.max(16, Math.min(34, Math.floor(slot * 0.56)));
    const spacing = Math.max(6, Math.floor(slot - barWidth));
    return { barWidth, spacing, initialSpacing: 8, endSpacing: 8, disableScroll: true };
  }

  if (safeCount <= 12) {
    const slot = available / safeCount;
    const barWidth = Math.max(11, Math.min(20, Math.floor(slot * 0.62)));
    const spacing = Math.max(4, Math.floor(slot - barWidth));
    return { barWidth, spacing, initialSpacing: 6, endSpacing: 6, disableScroll: true };
  }

  // Month (28–31 daily bars): fit whole shape across S23 width cleanly with sparse labels
  const slot = available / safeCount;
  const barWidth = Math.max(4, Math.floor(slot * 0.65));
  const spacing = Math.max(2, Math.floor(slot - barWidth));
  return { barWidth, spacing, initialSpacing: 4, endSpacing: 4, disableScroll: true };
}

export function AlcoholVolumeChart({ snapshot, volumeUnit, standardDrinkGrams }: ChartProps) {
  const [chartWidth, setChartWidth] = useState(320);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 100 && Math.abs(w - chartWidth) > 2) setChartWidth(w);
  };

  const geom = useMemo(
    () => computeBarGeometry(chartWidth, snapshot.rows.length),
    [chartWidth, snapshot.rows.length]
  );

  const { barData, maxValue } = useMemo(() => {
    let peak = 0;
    const data = snapshot.rows.map((row, idx) => {
      const val = volumeUnit === 'oz' ? mlToOz(row.metrics.pureAlcoholMl) : row.metrics.pureAlcoholMl;
      if (val > peak) peak = val;
      const isSelected = selectedIndex === idx;
      return {
        value: val,
        label: row.label,
        frontColor: val > 0 ? (isSelected ? '#FCD34D' : COLORS.alcohol) : '#1D1D1D',
        barBorderTopLeftRadius: geom.barWidth >= 10 ? 5 : 2,
        barBorderTopRightRadius: geom.barWidth >= 10 ? 5 : 2,
        onPress: () => setSelectedIndex((prev) => (prev === idx ? null : idx)),
      };
    });
    return {
      barData: data,
      maxValue: niceCeil(peak * 1.15),
    };
  }, [snapshot.rows, volumeUnit, selectedIndex, geom.barWidth]);

  const activeRow =
    selectedIndex !== null && snapshot.rows[selectedIndex]
      ? snapshot.rows[selectedIndex]
      : null;

  return (
    <View style={styles.card} onLayout={onLayout}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Pure Alcohol ({volumeUnit})</Text>
          <Text style={styles.subtitle}>
            Tap any bar to inspect · 1 std = {standardDrinkGrams}g
          </Text>
        </View>
        <View style={styles.legendChip}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.alcohol }]} />
          <Text style={styles.legendText}>Pure Alc</Text>
        </View>
      </View>

      {activeRow ? (
        <View style={styles.callout}>
          <Text style={styles.calloutTitle}>{activeRow.tableLabel}</Text>
          <Text style={[styles.calloutMeta, TABULAR_NUMS]}>
            <Text style={{ color: COLORS.alcohol, fontWeight: '700' }}>
              {formatVolume(activeRow.metrics.pureAlcoholMl, volumeUnit)}
            </Text>
            {' pure · '}
            <Text style={{ color: COLORS.textPrimary }}>
              {formatStdDrinks(activeRow.metrics.standardDrinks)} std
            </Text>
            {' · '}
            <Text style={{ color: COLORS.liquid }}>
              {formatVolume(activeRow.metrics.totalVolumeMl, volumeUnit, 0)}
            </Text>
            {` · ${activeRow.drinkCount} drink${activeRow.drinkCount === 1 ? '' : 's'}`}
          </Text>
        </View>
      ) : null}

      <View style={styles.chartWrap}>
        <BarChart
          data={barData}
          width={Math.max(220, chartWidth - 62)}
          height={196}
          barWidth={geom.barWidth}
          spacing={geom.spacing}
          initialSpacing={geom.initialSpacing}
          endSpacing={geom.endSpacing}
          disableScroll={geom.disableScroll}
          maxValue={maxValue}
          noOfSections={4}
          rulesColor="#1D1D1D"
          rulesThickness={1}
          xAxisColor="#2A2A2A"
          xAxisThickness={1}
          yAxisColor="#2A2A2A"
          yAxisThickness={1}
          yAxisLabelWidth={36}
          yAxisTextStyle={styles.yAxisText}
          xAxisLabelTextStyle={[
            styles.xAxisText,
            snapshot.rows.length > 14 && styles.xAxisTextTight,
          ]}
          labelsDistanceFromXaxis={4}
          formatYLabel={(label) => {
            const n = Number(label);
            if (!Number.isFinite(n)) return label;
            return n < 10 && n % 1 !== 0 ? n.toFixed(1) : String(Math.round(n));
          }}
          isAnimated={false}
          roundedTop={false}
          noOfSectionsBelowXAxis={0}
        />
      </View>

      <View style={styles.footerRow}>
        <Text style={styles.footerLabel}>Chart Total</Text>
        <Text style={[styles.footerValue, TABULAR_NUMS]}>
          <Text style={{ color: COLORS.alcohol }}>
            {formatVolumeValue(snapshot.totals.pureAlcoholMl, volumeUnit)} {volumeUnit}
          </Text>
          {' · '}
          {formatStdDrinks(snapshot.totals.standardDrinks)} std
        </Text>
      </View>
    </View>
  );
}

export function CaloriesStackedChart({ snapshot }: Omit<ChartProps, 'volumeUnit' | 'standardDrinkGrams'>) {
  const [chartWidth, setChartWidth] = useState(320);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 100 && Math.abs(w - chartWidth) > 2) setChartWidth(w);
  };

  const geom = useMemo(
    () => computeBarGeometry(chartWidth, snapshot.rows.length),
    [chartWidth, snapshot.rows.length]
  );

  const { stackData, maxValue } = useMemo(() => {
    let peak = 0;
    const data = snapshot.rows.map((row, idx) => {
      const alc = row.metrics.alcoholCalories;
      const mix = row.metrics.mixerCalories;
      const total = alc + mix;
      if (total > peak) peak = total;
      const isSelected = selectedIndex === idx;
      const radius = geom.barWidth >= 10 ? 4 : 2;
      return {
        label: row.label,
        onPress: () => setSelectedIndex((prev) => (prev === idx ? null : idx)),
        stacks: [
          {
            value: alc > 0 ? alc : 0,
            color: isSelected ? '#FCD34D' : COLORS.alcohol,
            borderTopLeftRadius: mix <= 0 ? radius : 0,
            borderTopRightRadius: mix <= 0 ? radius : 0,
          },
          {
            value: mix > 0 ? mix : 0,
            color: isSelected ? '#FDA4AF' : COLORS.calories,
            borderTopLeftRadius: radius,
            borderTopRightRadius: radius,
          },
        ],
      };
    });
    return {
      stackData: data,
      maxValue: niceCeil(peak * 1.15),
    };
  }, [snapshot.rows, selectedIndex, geom.barWidth]);

  const activeRow =
    selectedIndex !== null && snapshot.rows[selectedIndex]
      ? snapshot.rows[selectedIndex]
      : null;

  return (
    <View style={styles.card} onLayout={onLayout}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Calories Breakdown (kcal)</Text>
          <Text style={styles.subtitle}>Tap any bar for Alcohol vs. Mixer/Carb split</Text>
        </View>
      </View>

      <View style={styles.legendRow}>
        <View style={styles.legendChip}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.alcohol }]} />
          <Text style={styles.legendText}>Alcohol kcal</Text>
        </View>
        <View style={styles.legendChip}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.calories }]} />
          <Text style={styles.legendText}>Mixer / Carb kcal</Text>
        </View>
      </View>

      {activeRow ? (
        <View style={styles.callout}>
          <Text style={styles.calloutTitle}>{activeRow.tableLabel}</Text>
          <Text style={[styles.calloutMeta, TABULAR_NUMS]}>
            <Text style={{ color: COLORS.textPrimary, fontWeight: '700' }}>
              {formatKcal(activeRow.metrics.totalCalories)} kcal
            </Text>
            {' = '}
            <Text style={{ color: COLORS.alcohol }}>
              {formatKcal(activeRow.metrics.alcoholCalories)} alc
            </Text>
            {' + '}
            <Text style={{ color: COLORS.calories }}>
              {formatKcal(activeRow.metrics.mixerCalories)} mixer
            </Text>
          </Text>
        </View>
      ) : null}

      <View style={styles.chartWrap}>
        <BarChart
          stackData={stackData}
          width={Math.max(220, chartWidth - 62)}
          height={196}
          barWidth={geom.barWidth}
          spacing={geom.spacing}
          initialSpacing={geom.initialSpacing}
          endSpacing={geom.endSpacing}
          disableScroll={geom.disableScroll}
          maxValue={maxValue}
          noOfSections={4}
          rulesColor="#1D1D1D"
          rulesThickness={1}
          xAxisColor="#2A2A2A"
          xAxisThickness={1}
          yAxisColor="#2A2A2A"
          yAxisThickness={1}
          yAxisLabelWidth={40}
          yAxisTextStyle={styles.yAxisText}
          xAxisLabelTextStyle={[
            styles.xAxisText,
            snapshot.rows.length > 14 && styles.xAxisTextTight,
          ]}
          labelsDistanceFromXaxis={4}
          formatYLabel={(label) => {
            const n = Number(label);
            return Number.isFinite(n) ? String(Math.round(n)) : label;
          }}
          isAnimated={false}
          noOfSectionsBelowXAxis={0}
        />
      </View>

      <View style={styles.footerRow}>
        <Text style={styles.footerLabel}>Chart Total</Text>
        <Text style={[styles.footerValue, TABULAR_NUMS]}>
          <Text style={{ color: COLORS.calories }}>
            {formatKcal(snapshot.totals.totalCalories)} kcal
          </Text>
          {' ('}
          <Text style={{ color: COLORS.alcohol }}>
            {formatKcal(snapshot.totals.alcoholCalories)}
          </Text>
          {' + '}
          <Text style={{ color: COLORS.calories }}>
            {formatKcal(snapshot.totals.mixerCalories)}
          </Text>
          {')'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '500',
  },
  callout: {
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    marginTop: SPACING.sm,
  },
  calloutTitle: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  calloutMeta: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    marginTop: 2,
  },
  chartWrap: {
    marginTop: SPACING.md,
    marginLeft: -4,
    paddingBottom: 4,
  },
  yAxisText: {
    color: COLORS.textMuted,
    fontSize: 10,
  },
  xAxisText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    textAlign: 'center',
  },
  xAxisTextTight: {
    fontSize: 9,
    width: 22,
    marginLeft: -4,
  },
  footerRow: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
    fontWeight: '500',
  },
  footerValue: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
});
