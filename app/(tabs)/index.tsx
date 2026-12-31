import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import {
  createDrinkLog,
  deleteDrinkLog,
  getLogsInRange,
  loadSampleData,
} from '../../src/db/repository';
import type { DrinkLogRecord } from '../../src/db/types';
import {
  triggerDeleteHaptic,
  triggerLightHaptic,
  triggerSuccessHaptic,
} from '../../src/services/haptics';
import {
  calculateDrinkMetrics,
  formatKcal,
  formatStdDrinks,
  formatVolume,
  formatVolumeValue,
  sumDrinkMetrics,
} from '../../src/utils/calculations';
import {
  buildTimeRange,
  formatShortDate,
  formatShortTime,
  startOfLocalDay,
} from '../../src/utils/dateUtils';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TABULAR_NUMS, TOUCH_TARGET } from '../../src/utils/theme';
import { DrinkIcon } from '../../src/components/DrinkIcon';
import { KpiCard } from '../../src/components/KpiCard';
import { RecentFrequentStrip } from '../../src/components/RecentFrequentStrip';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const {
    ready,
    settings,
    recentFrequentDrinks,
    dataVersion,
    openLogModal,
    bumpDataVersion,
  } = useApp();

  const [recentLogs, setRecentLogs] = useState<DrinkLogRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30, 0, 0, 0, 0);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    const rows = await getLogsInRange(thirtyDaysAgo.getTime(), tomorrow.getTime());
    setRecentLogs(rows);
  }, []);

  useEffect(() => {
    if (!ready) return;
    loadData().catch((err) => console.error('Failed to load logs:', err));
  }, [ready, dataVersion, loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await bumpDataVersion();
    await loadData();
    setRefreshing(false);
  };

  const todayBounds = useMemo(() => buildTimeRange(new Date(), 'day', new Date()), [dataVersion]);

  const { todayLogs, todayTotals, todayDrinkCount, olderLogs } = useMemo(() => {
    const tLogs: DrinkLogRecord[] = [];
    const oLogs: DrinkLogRecord[] = [];
    for (const log of recentLogs) {
      if (log.consumedAt >= todayBounds.startMs && log.consumedAt < todayBounds.endMs) {
        tLogs.push(log);
      } else {
        oLogs.push(log);
      }
    }
    const metricsList = tLogs.map((l) =>
      calculateDrinkMetrics({
        volumeMlPerUnit: l.volumeMl,
        abvPercent: l.abvPercent,
        mixerCaloriesPerUnit: l.mixerCalories,
        quantity: l.quantity,
        standardDrinkGrams: settings.standardDrinkGrams,
      })
    );
    const totals = sumDrinkMetrics(metricsList, settings.standardDrinkGrams);
    const drinkCount = tLogs.reduce((acc, l) => acc + l.quantity, 0);
    return {
      todayLogs: tLogs,
      todayTotals: totals,
      todayDrinkCount: drinkCount,
      olderLogs: oLogs.slice(0, 20),
    };
  }, [recentLogs, todayBounds, settings.standardDrinkGrams]);

  const handleDuplicate = async (log: DrinkLogRecord) => {
    try {
      await createDrinkLog({
        drinkId: log.drinkId,
        drinkName: log.drinkName,
        category: log.category,
        volumeMl: log.volumeMl,
        abvPercent: log.abvPercent,
        mixerCalories: log.mixerCalories,
        quantity: log.quantity,
        note: log.note,
        consumedAt: Date.now(),
      });
      triggerSuccessHaptic();
      await bumpDataVersion();
    } catch (err) {
      Alert.alert('Duplicate Failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleQuickDelete = (log: DrinkLogRecord) => {
    Alert.alert('Delete Entry', `Remove "${log.drinkName}" from your log?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          triggerDeleteHaptic();
          await deleteDrinkLog(log.id);
          await bumpDataVersion();
        },
      },
    ]);
  };

  const handleLoadDemo = async () => {
    triggerLightHaptic();
    await loadSampleData();
    await bumpDataVersion();
  };

  const renderLogRow = (log: DrinkLogRecord, showDate: boolean) => {
    const m = calculateDrinkMetrics({
      volumeMlPerUnit: log.volumeMl,
      abvPercent: log.abvPercent,
      mixerCaloriesPerUnit: log.mixerCalories,
      quantity: log.quantity,
      standardDrinkGrams: settings.standardDrinkGrams,
    });

    return (
      <Pressable
        key={log.id}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${log.drinkName}`}
        onPress={() => {
          triggerLightHaptic();
          openLogModal({ editLog: log });
        }}
        onLongPress={() => handleQuickDelete(log)}
        style={({ pressed }) => [styles.logCard, pressed && styles.logCardPressed]}
      >
        <DrinkIcon category={log.category} size={38} />
        <View style={styles.logBody}>
          <View style={styles.logTopLine}>
            <Text style={styles.logName} numberOfLines={1}>
              {log.drinkName}
              {log.quantity > 1 ? ` ×${log.quantity}` : ''}
            </Text>
            {log.isSample ? (
              <View style={styles.samplePill}>
                <Text style={styles.samplePillText}>Sample</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.logMeta} numberOfLines={1}>
            {formatVolume(log.volumeMl * log.quantity, settings.volumeUnit, 0)} · {log.abvPercent}% ·{' '}
            {showDate ? `${formatShortDate(log.consumedAt)} ` : ''}
            {formatShortTime(log.consumedAt)}
          </Text>

          <View style={styles.metricPills}>
            <Text style={[styles.pillAlc, TABULAR_NUMS]}>
              {formatVolume(m.pureAlcoholMl, settings.volumeUnit)} pure
            </Text>
            <Text style={styles.pillDot}>·</Text>
            <Text style={[styles.pillStd, TABULAR_NUMS]}>
              {formatStdDrinks(m.standardDrinks)} std
            </Text>
            <Text style={styles.pillDot}>·</Text>
            <Text style={[styles.pillKcal, TABULAR_NUMS]}>
              {formatKcal(m.totalCalories)} kcal
            </Text>
          </View>

          {log.note ? (
            <Text style={styles.logNote} numberOfLines={1}>
              {log.note}
            </Text>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Duplicate ${log.drinkName}`}
          onPress={(e) => {
            e.stopPropagation();
            handleDuplicate(log);
          }}
          style={({ pressed }) => [styles.dupBtn, pressed && styles.dupBtnPressed]}
        >
          <Ionicons name="copy-outline" size={18} color={COLORS.textSecondary} />
        </Pressable>
      </Pressable>
    );
  };

  const todayFormatted = startOfLocalDay(new Date()).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, 10) }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.alcohol}
            colors={[COLORS.alcohol]}
            progressBackgroundColor={COLORS.cardElevated}
          />
        }
        contentContainerStyle={styles.scrollContent}
      >
        {/* Top Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.appTitle}>PourTracker</Text>
            <Text style={styles.dateSub}>{todayFormatted}</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Scan Drink"
            onPress={() => {
              triggerLightHaptic();
              openLogModal({ startWithScanner: true });
            }}
            style={({ pressed }) => [styles.scanPill, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="scan-outline" size={16} color={COLORS.alcohol} />
            <Text style={styles.scanPillText}>Scan</Text>
          </Pressable>
        </View>

        {/* Today KPI Trio */}
        <View style={styles.todaySection}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionLabel}>TODAY</Text>
            <Text style={[styles.sectionSub, TABULAR_NUMS]}>
              {formatStdDrinks(todayTotals.standardDrinks)} std · {todayDrinkCount} drink
              {todayDrinkCount === 1 ? '' : 's'}
            </Text>
          </View>
          <View style={styles.kpiRow}>
            <KpiCard
              compact
              label="Pure Alc"
              value={formatVolumeValue(todayTotals.pureAlcoholMl, settings.volumeUnit, 1)}
              unit={settings.volumeUnit}
              accentColor={COLORS.alcohol}
            />
            <KpiCard
              compact
              label="Liquid"
              value={formatVolumeValue(
                todayTotals.totalVolumeMl,
                settings.volumeUnit,
                settings.volumeUnit === 'oz' ? 1 : 0
              )}
              unit={settings.volumeUnit}
              accentColor={COLORS.liquid}
            />
            <KpiCard
              compact
              label="Calories"
              value={formatKcal(todayTotals.totalCalories)}
              unit="kcal"
              accentColor={COLORS.calories}
            />
          </View>
        </View>

        {/* 1-Tap Recent & Frequent Strip */}
        <RecentFrequentStrip
          drinks={recentFrequentDrinks}
          volumeUnit={settings.volumeUnit}
          onSelect={(drink) => openLogModal({ drink })}
        />

        {/* Today's Entries */}
        <View style={styles.listSection}>
          <Text style={styles.sectionLabel}>TODAY&apos;S LOG ({todayLogs.length})</Text>

          {todayLogs.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="wine-outline" size={26} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>Nothing logged today</Text>
              <Text style={styles.emptySub}>
                Tap a chip above or press + below to log a drink in 1–2 taps.
              </Text>
              {recentLogs.length === 0 ? (
                <Pressable onPress={handleLoadDemo} style={styles.demoBtn}>
                  <Text style={styles.demoBtnText}>Load Sample Data</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View style={styles.stackGap}>{todayLogs.map((l) => renderLogRow(l, false))}</View>
          )}
        </View>

        {/* Earlier Recent Entries */}
        {olderLogs.length > 0 ? (
          <View style={styles.listSection}>
            <Text style={styles.sectionLabel}>RECENT HISTORY</Text>
            <View style={styles.stackGap}>{olderLogs.map((l) => renderLogRow(l, true))}</View>
          </View>
        ) : null}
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
    paddingBottom: SPACING.xxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  appTitle: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  dateSub: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    marginTop: 1,
  },
  scanPill: {
    minHeight: TOUCH_TARGET - 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.alcoholBorder,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
  },
  scanPillText: {
    color: COLORS.alcohol,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  todaySection: {
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginBottom: SPACING.sm,
  },
  sectionSub: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    marginBottom: SPACING.sm,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  listSection: {
    paddingHorizontal: SPACING.lg,
    marginTop: SPACING.xl,
  },
  stackGap: {
    gap: SPACING.sm,
  },
  logCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  logCardPressed: {
    backgroundColor: COLORS.cardElevated,
    borderColor: COLORS.borderStrong,
  },
  logBody: {
    flex: 1,
    minWidth: 0,
  },
  logTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  logName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    flexShrink: 1,
  },
  samplePill: {
    backgroundColor: COLORS.chip,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.xs,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  samplePillText: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  logMeta: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    marginTop: 2,
  },
  metricPills: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  pillAlc: {
    color: COLORS.alcohol,
    fontSize: 11,
    fontWeight: '600',
  },
  pillStd: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '500',
  },
  pillKcal: {
    color: COLORS.calories,
    fontSize: 11,
    fontWeight: '600',
  },
  pillDot: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  logNote: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 3,
  },
  dupBtn: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dupBtnPressed: {
    borderColor: COLORS.alcoholBorder,
    backgroundColor: COLORS.chipActive,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    marginTop: 4,
  },
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    textAlign: 'center',
    lineHeight: 18,
  },
  demoBtn: {
    marginTop: SPACING.sm,
    minHeight: TOUCH_TARGET - 4,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.alcoholBorder,
    backgroundColor: COLORS.alcoholDim,
    justifyContent: 'center',
    alignItems: 'center',
  },
  demoBtnText: {
    color: COLORS.alcohol,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
});
