import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { getLogsInRange, loadSampleData } from '../../src/db/repository';
import type { DrinkLogRecord } from '../../src/db/types';
import { triggerLightHaptic } from '../../src/services/haptics';
import { buildAnalyticsSnapshot } from '../../src/utils/analytics';
import {
  formatKcal,
  formatStdDrinks,
  formatVolumeValue,
} from '../../src/utils/calculations';
import {
  buildTimeRange,
  shiftAnchorDate,
  type Timeframe,
} from '../../src/utils/dateUtils';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TOUCH_TARGET } from '../../src/utils/theme';
import { KpiCard } from '../../src/components/KpiCard';
import {
  AlcoholVolumeChart,
  CaloriesStackedChart,
} from '../../src/components/AnalyticsCharts';
import {
  AlcoholVolumeTable,
  CaloriesTable,
} from '../../src/components/AnalyticsTables';

type MetricTab = 'alcohol' | 'calories';
type ViewMode = 'chart' | 'table';

const TIMEFRAMES: Array<{ key: Timeframe; label: string }> = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
];

export default function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const { ready, settings, dataVersion, bumpDataVersion, openLogModal } = useApp();

  const [timeframe, setTimeframe] = useState<Timeframe>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [metric, setMetric] = useState<MetricTab>('alcohol');
  const [viewMode, setViewMode] = useState<ViewMode>('chart');
  const [logs, setLogs] = useState<DrinkLogRecord[]>([]);

  const range = useMemo(
    () => buildTimeRange(anchorDate, timeframe, new Date()),
    [anchorDate, timeframe]
  );

  const loadRange = useCallback(async () => {
    const rows = await getLogsInRange(range.startMs, range.endMs);
    setLogs(rows);
  }, [range.startMs, range.endMs]);

  useEffect(() => {
    if (!ready) return;
    loadRange().catch((err) => console.error('Analytics load error:', err));
  }, [ready, dataVersion, loadRange]);

  const snapshot = useMemo(
    () => buildAnalyticsSnapshot(logs, range, settings.standardDrinkGrams),
    [logs, range, settings.standardDrinkGrams]
  );

  const isCurrentPeriod = useMemo(() => {
    const nowRange = buildTimeRange(new Date(), timeframe, new Date());
    return nowRange.startMs === range.startMs;
  }, [timeframe, range.startMs]);

  const avgKcalSubtitle =
    timeframe === 'day'
      ? 'per drink'
      : timeframe === 'year'
        ? 'per active mo'
        : 'per active day';

  const avgKcalValue =
    timeframe === 'day'
      ? snapshot.avgPerDrink.totalCalories
      : snapshot.avgPerActiveBucket.totalCalories;

  const handleLoadSample = async () => {
    triggerLightHaptic();
    await loadSampleData();
    await bumpDataVersion();
  };

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, 10) }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Analytics</Text>
          {!isCurrentPeriod ? (
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                setAnchorDate(new Date());
              }}
              style={styles.jumpTodayBtn}
            >
              <Text style={styles.jumpTodayText}>Current</Text>
            </Pressable>
          ) : null}
        </View>

        {/* 1. Timeframe switcher: Day | Week | Month | Year */}
        <View style={styles.segmented}>
          {TIMEFRAMES.map((tf) => {
            const active = timeframe === tf.key;
            return (
              <Pressable
                key={tf.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  triggerLightHaptic();
                  setTimeframe(tf.key);
                }}
                style={[styles.segBtn, active && styles.segBtnActive]}
              >
                <Text style={[styles.segText, active && styles.segTextActive]}>
                  {tf.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Period Navigator (prev / next arrows) */}
        <View style={styles.periodNav}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous period"
            onPress={() => {
              triggerLightHaptic();
              setAnchorDate((prev) => shiftAnchorDate(prev, timeframe, -1));
            }}
            style={styles.arrowBtn}
          >
            <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
          </Pressable>

          <View style={styles.periodCenter}>
            <Text style={styles.periodTitle} numberOfLines={1}>
              {range.title}
            </Text>
            {range.subtitle ? (
              <Text style={styles.periodSub} numberOfLines={1}>
                {range.subtitle}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next period"
            onPress={() => {
              triggerLightHaptic();
              setAnchorDate((prev) => shiftAnchorDate(prev, timeframe, 1));
            }}
            style={styles.arrowBtn}
          >
            <Ionicons name="chevron-forward" size={20} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        {/* 2. Separate Metric Tabs: Alcohol Volume vs Calories */}
        <View style={styles.metricRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: metric === 'alcohol' }}
            onPress={() => {
              triggerLightHaptic();
              setMetric('alcohol');
            }}
            style={[
              styles.metricTab,
              metric === 'alcohol' && styles.metricTabAlcohol,
            ]}
          >
            <View style={[styles.metricDot, { backgroundColor: COLORS.alcohol }]} />
            <Text
              style={[
                styles.metricTabText,
                metric === 'alcohol' && { color: COLORS.alcohol },
              ]}
            >
              Alcohol Volume
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: metric === 'calories' }}
            onPress={() => {
              triggerLightHaptic();
              setMetric('calories');
            }}
            style={[
              styles.metricTab,
              metric === 'calories' && styles.metricTabCalories,
            ]}
          >
            <View style={[styles.metricDot, { backgroundColor: COLORS.calories }]} />
            <Text
              style={[
                styles.metricTabText,
                metric === 'calories' && { color: COLORS.calories },
              ]}
            >
              Calories
            </Text>
          </Pressable>
        </View>

        {/* 3. KPI Grid (2x2 for Galaxy S23 360dp readability) */}
        {metric === 'alcohol' ? (
          <View style={styles.kpiGrid}>
            <View style={styles.kpiRow}>
              <KpiCard
                label="Pure Alcohol"
                value={formatVolumeValue(snapshot.totals.pureAlcoholMl, settings.volumeUnit)}
                unit={settings.volumeUnit}
                subtitle={`${snapshot.totals.pureAlcoholGrams.toFixed(1)} g ethanol`}
                accentColor={COLORS.alcohol}
              />
              <KpiCard
                label="Standard Drinks"
                value={formatStdDrinks(snapshot.totals.standardDrinks)}
                subtitle={`${settings.standardDrinkGrams} g definition`}
                accentColor={COLORS.textPrimary}
              />
            </View>
            <View style={styles.kpiRow}>
              <KpiCard
                label="Total Liquid"
                value={formatVolumeValue(
                  snapshot.totals.totalVolumeMl,
                  settings.volumeUnit,
                  settings.volumeUnit === 'oz' ? 1 : 0
                )}
                unit={settings.volumeUnit}
                subtitle={
                  snapshot.totals.totalVolumeMl > 0
                    ? `${snapshot.totals.effectiveAbvPercent.toFixed(1)}% eff. ABV`
                    : 'No volume'
                }
                accentColor={COLORS.liquid}
              />
              <KpiCard
                label="Drink Count"
                value={String(snapshot.totalDrinkCount)}
                subtitle={`${snapshot.activeBucketCount} active period${
                  snapshot.activeBucketCount === 1 ? '' : 's'
                }`}
                accentColor={COLORS.textPrimary}
              />
            </View>
          </View>
        ) : (
          <View style={styles.kpiGrid}>
            <View style={styles.kpiRow}>
              <KpiCard
                label="Total kcal"
                value={formatKcal(snapshot.totals.totalCalories)}
                unit="kcal"
                subtitle={`${snapshot.totalDrinkCount} drink${
                  snapshot.totalDrinkCount === 1 ? '' : 's'
                }`}
                accentColor={COLORS.textPrimary}
              />
              <KpiCard
                label="Alcohol kcal"
                value={formatKcal(snapshot.totals.alcoholCalories)}
                unit="kcal"
                subtitle={
                  snapshot.totals.totalCalories > 0
                    ? `${Math.round(
                        (snapshot.totals.alcoholCalories / snapshot.totals.totalCalories) * 100
                      )}% of total`
                    : '0%'
                }
                accentColor={COLORS.alcohol}
              />
            </View>
            <View style={styles.kpiRow}>
              <KpiCard
                label="Mixer / Carb"
                value={formatKcal(snapshot.totals.mixerCalories)}
                unit="kcal"
                subtitle={
                  snapshot.totals.totalCalories > 0
                    ? `${Math.round(
                        (snapshot.totals.mixerCalories / snapshot.totals.totalCalories) * 100
                      )}% of total`
                    : '0%'
                }
                accentColor={COLORS.calories}
              />
              <KpiCard
                label="Avg kcal"
                value={formatKcal(avgKcalValue)}
                unit="kcal"
                subtitle={avgKcalSubtitle}
                accentColor={COLORS.textSecondary}
              />
            </View>
          </View>
        )}

        {/* 4. View Toggle: Chart View | Table View */}
        <View style={styles.viewToggle}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: viewMode === 'chart' }}
            onPress={() => {
              triggerLightHaptic();
              setViewMode('chart');
            }}
            style={[styles.viewBtn, viewMode === 'chart' && styles.viewBtnActive]}
          >
            <Ionicons
              name="bar-chart"
              size={15}
              color={viewMode === 'chart' ? COLORS.textPrimary : COLORS.textMuted}
            />
            <Text
              style={[
                styles.viewBtnText,
                viewMode === 'chart' && styles.viewBtnTextActive,
              ]}
            >
              Chart View
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: viewMode === 'table' }}
            onPress={() => {
              triggerLightHaptic();
              setViewMode('table');
            }}
            style={[styles.viewBtn, viewMode === 'table' && styles.viewBtnActive]}
          >
            <Ionicons
              name="grid"
              size={15}
              color={viewMode === 'table' ? COLORS.textPrimary : COLORS.textMuted}
            />
            <Text
              style={[
                styles.viewBtnText,
                viewMode === 'table' && styles.viewBtnTextActive,
              ]}
            >
              Table View
            </Text>
          </Pressable>
        </View>

        {/* 5. Content: Empty State or Dedicated Chart / Table */}
        {snapshot.totalDrinkCount === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="analytics-outline" size={30} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No drinks in {range.title}</Text>
            <Text style={styles.emptySub}>
              Browse another period with the arrows above, log a drink, or load sample data to preview charts and tables.
            </Text>
            <View style={styles.emptyActions}>
              <Pressable onPress={() => openLogModal()} style={styles.emptyPrimary}>
                <Text style={styles.emptyPrimaryText}>+ Log Drink</Text>
              </Pressable>
              <Pressable onPress={handleLoadSample} style={styles.emptySecondary}>
                <Text style={styles.emptySecondaryText}>Load Sample</Text>
              </Pressable>
            </View>
          </View>
        ) : metric === 'alcohol' ? (
          viewMode === 'chart' ? (
            <AlcoholVolumeChart
              snapshot={snapshot}
              volumeUnit={settings.volumeUnit}
              standardDrinkGrams={settings.standardDrinkGrams}
            />
          ) : (
            <AlcoholVolumeTable snapshot={snapshot} volumeUnit={settings.volumeUnit} />
          )
        ) : viewMode === 'chart' ? (
          <CaloriesStackedChart snapshot={snapshot} />
        ) : (
          <CaloriesTable snapshot={snapshot} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  jumpTodayBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    justifyContent: 'center',
  },
  jumpTodayText: {
    color: COLORS.alcohol,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
    marginBottom: SPACING.md,
  },
  segBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: COLORS.chipActive,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  segText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  segTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  periodNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 4,
    marginBottom: SPACING.md,
  },
  arrowBtn: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  periodTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  periodSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  metricRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  metricTab: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metricTabAlcohol: {
    backgroundColor: COLORS.alcoholDim,
    borderColor: COLORS.alcohol,
  },
  metricTabCalories: {
    backgroundColor: COLORS.caloriesDim,
    borderColor: COLORS.calories,
  },
  metricDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  metricTabText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  kpiGrid: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
    marginBottom: SPACING.md,
  },
  viewBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  viewBtnActive: {
    backgroundColor: COLORS.chipActive,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  viewBtnText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  viewBtnTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  emptyPrimary: {
    minHeight: TOUCH_TARGET - 4,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.alcohol,
    justifyContent: 'center',
  },
  emptyPrimaryText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  emptySecondary: {
    minHeight: TOUCH_TARGET - 4,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    justifyContent: 'center',
  },
  emptySecondaryText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
});
