import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DrinkIngredient } from '../db/seedDrinks';
import type { ScanConfidence } from '../services/visionScanner';
import {
  calculateFromIngredients,
  formatKcal,
  formatStdDrinks,
  formatVolume,
  type VolumeUnit,
} from '../utils/calculations';
import { triggerLightHaptic } from '../services/haptics';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TABULAR_NUMS, TOUCH_TARGET } from '../utils/theme';

export type ReviewSourceBadge =
  | 'demo'
  | 'gemini_vision'
  | 'open_food_facts'
  | 'local_cache'
  | 'manual';

export interface ScanReviewInitialData {
  drinkName: string;
  ingredients: DrinkIngredient[];
  confidence: ScanConfidence;
  confidenceNote: string;
  source: ReviewSourceBadge;
  imageUri?: string | null;
  barcode?: string | null;
  missingAbvWarning?: boolean;
  modelLabel?: string;
}

interface EditableIngredientRow {
  id: string;
  name: string;
  volumeText: string;
  abvText: string;
  mixerKcalText: string;
}

interface ScanReviewSheetProps {
  initialData: ScanReviewInitialData;
  volumeUnit: VolumeUnit;
  standardDrinkGrams: number;
  saving: boolean;
  refreshingWeb?: boolean;
  onRefreshFromWeb?: (barcode: string) => void;
  onSwitchToAiScan?: (barcode?: string) => void;
  onCancel: () => void;
  onConfirm: (payload: {
    drinkName: string;
    volumeMl: number;
    abvPercent: number;
    mixerCalories: number;
    saveToMyDrinks: boolean;
    ingredients: DrinkIngredient[];
    barcode: string | null;
    source: ReviewSourceBadge;
    imageUrl: string | null;
  }) => void;
}

let rowIdCounter = 1;
function makeRowId(): string {
  rowIdCounter += 1;
  return `ing-${Date.now().toString(36)}-${rowIdCounter}`;
}

function toEditableRows(list: DrinkIngredient[]): EditableIngredientRow[] {
  return list.map((item) => ({
    id: makeRowId(),
    name: item.name,
    volumeText: String(Math.round(item.estimatedVolumeMl * 10) / 10),
    abvText: String(Math.round(item.abvPercent * 10) / 10),
    mixerKcalText: String(Math.round(item.mixerCalories * 10) / 10),
  }));
}

function toNumericIngredients(rows: EditableIngredientRow[]): DrinkIngredient[] {
  return rows.map((r) => {
    const vol = Number(r.volumeText);
    const abv = Number(r.abvText);
    const mixer = Number(r.mixerKcalText);
    return {
      name: r.name.trim() || 'Ingredient',
      estimatedVolumeMl: Number.isFinite(vol) && vol >= 0 ? vol : 0,
      abvPercent: Number.isFinite(abv) ? Math.max(0, Math.min(96, abv)) : 0,
      mixerCalories: Number.isFinite(mixer) && mixer >= 0 ? mixer : 0,
    };
  });
}

export function ScanReviewSheet({
  initialData,
  volumeUnit,
  standardDrinkGrams,
  saving,
  refreshingWeb = false,
  onRefreshFromWeb,
  onSwitchToAiScan,
  onCancel,
  onConfirm,
}: ScanReviewSheetProps) {
  const [drinkName, setDrinkName] = useState(initialData.drinkName);
  const [rows, setRows] = useState<EditableIngredientRow[]>(() =>
    toEditableRows(initialData.ingredients)
  );
  const [saveToMyDrinks, setSaveToMyDrinks] = useState(true);

  const numericIngredients = useMemo(() => toNumericIngredients(rows), [rows]);

  // Routed directly through src/utils/calculations.ts for zero rounding drift vs Analytics
  const liveMetrics = useMemo(
    () => calculateFromIngredients(numericIngredients, standardDrinkGrams),
    [numericIngredients, standardDrinkGrams]
  );

  const updateRow = (id: string, patch: Partial<EditableIngredientRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    triggerLightHaptic();
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const addRow = () => {
    triggerLightHaptic();
    setRows((prev) => [
      ...prev,
      {
        id: makeRowId(),
        name: prev.length === 0 ? drinkName || 'Base Drink' : 'Mixer',
        volumeText: prev.length === 0 ? '45' : '150',
        abvText: prev.length === 0 ? '40' : '0',
        mixerKcalText: '0',
      },
    ]);
  };

  const badgeMeta = (() => {
    switch (initialData.source) {
      case 'demo':
        return { label: 'DEMO ESTIMATE', color: COLORS.alcohol, bg: COLORS.alcoholDim, border: COLORS.alcoholBorder, icon: 'flask-outline' as const };
      case 'gemini_vision':
        return { label: initialData.modelLabel ? `GEMINI · ${initialData.modelLabel}` : 'GEMINI VISION', color: COLORS.success, bg: COLORS.successDim, border: 'rgba(16, 185, 129, 0.4)', icon: 'sparkles' as const };
      case 'open_food_facts':
        return { label: 'OPEN FOOD FACTS', color: COLORS.liquid, bg: COLORS.liquidDim, border: COLORS.liquidBorder, icon: 'barcode-outline' as const };
      case 'local_cache':
        return { label: 'SAVED LOCALLY', color: COLORS.success, bg: COLORS.successDim, border: 'rgba(16, 185, 129, 0.4)', icon: 'cloud-done-outline' as const };
      default:
        return { label: 'MANUAL ENTRY', color: COLORS.textSecondary, bg: COLORS.cardElevated, border: COLORS.borderStrong, icon: 'create-outline' as const };
    }
  })();

  const confMeta = (() => {
    if (initialData.confidence === 'high') {
      return { label: 'HIGH', color: COLORS.success, border: 'rgba(16, 185, 129, 0.4)' };
    }
    if (initialData.confidence === 'medium') {
      return { label: 'MEDIUM', color: COLORS.alcohol, border: COLORS.alcoholBorder };
    }
    return { label: 'LOW', color: COLORS.calories, border: COLORS.caloriesBorder };
  })();

  const canSubmit = liveMetrics.totalVolumeMl > 0 && !saving;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.scroll}
    >
      {/* Prominent Amber Demo Mode Banner (exact wording required) */}
      {initialData.source === 'demo' ? (
        <View style={styles.demoBanner}>
          <Ionicons name="flask" size={16} color={COLORS.alcohol} />
          <Text style={styles.demoBannerText}>
            Demo mode — add a Gemini API key in Settings for live scanning
          </Text>
        </View>
      ) : null}

      {/* Missing ABV Warning Banner */}
      {initialData.missingAbvWarning ? (
        <View style={styles.warnBanner}>
          <Ionicons name="warning" size={16} color={COLORS.alcohol} />
          <View style={{ flex: 1 }}>
            <Text style={styles.warnBannerText}>
              ABV% missing in Open Food Facts — verify or scan the label with AI.
            </Text>
            {onSwitchToAiScan ? (
              <Pressable
                onPress={() => onSwitchToAiScan(initialData.barcode ?? undefined)}
                style={styles.inlineAiLink}
              >
                <Text style={styles.inlineAiLinkText}>Scan Label with Gemini AI →</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Preview Thumbnail + Source/Confidence Badges */}
      <View style={styles.previewRow}>
        {initialData.imageUri ? (
          <Image source={{ uri: initialData.imageUri }} style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.thumbFallback]}>
            <Ionicons name="barcode-outline" size={28} color={COLORS.liquid} />
          </View>
        )}

        <View style={styles.previewMeta}>
          <View style={styles.badgesWrap}>
            <View
              style={[
                styles.badge,
                { backgroundColor: badgeMeta.bg, borderColor: badgeMeta.border },
              ]}
            >
              <Ionicons name={badgeMeta.icon} size={11} color={badgeMeta.color} />
              <Text style={[styles.badgeText, { color: badgeMeta.color }]} numberOfLines={1}>
                {badgeMeta.label}
              </Text>
            </View>
            <View style={[styles.badge, { borderColor: confMeta.border, backgroundColor: COLORS.bg }]}>
              <Text style={[styles.badgeText, { color: confMeta.color }]}>
                {confMeta.label} CONF
              </Text>
            </View>
          </View>

          <Text style={styles.confidenceNote}>{initialData.confidenceNote}</Text>

          {initialData.barcode ? (
            <View style={styles.barcodeRow}>
              <Text style={[styles.barcodeText, TABULAR_NUMS]}>
                #{initialData.barcode}
              </Text>
              {initialData.source === 'local_cache' && onRefreshFromWeb ? (
                <Pressable
                  disabled={refreshingWeb}
                  onPress={() => onRefreshFromWeb(initialData.barcode!)}
                  style={styles.refreshBtn}
                >
                  {refreshingWeb ? (
                    <ActivityIndicator size="small" color={COLORS.liquid} />
                  ) : (
                    <>
                      <Ionicons name="refresh" size={12} color={COLORS.liquid} />
                      <Text style={styles.refreshText}>Refresh from web</Text>
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      {/* Live Output Summary synced with src/utils/calculations.ts */}
      <View style={styles.liveCard}>
        <View style={styles.liveCol}>
          <Text style={styles.liveLabel}>Pure Alc</Text>
          <Text style={[styles.liveVal, { color: COLORS.alcohol }, TABULAR_NUMS]}>
            {formatVolume(liveMetrics.pureAlcoholMl, volumeUnit)}
          </Text>
          <Text style={styles.liveSub}>{formatStdDrinks(liveMetrics.standardDrinks)} std</Text>
        </View>
        <View style={styles.liveDivider} />
        <View style={styles.liveCol}>
          <Text style={styles.liveLabel}>Liquid</Text>
          <Text style={[styles.liveVal, { color: COLORS.liquid }, TABULAR_NUMS]}>
            {formatVolume(liveMetrics.totalVolumeMl, volumeUnit, 0)}
          </Text>
          <Text style={styles.liveSub}>{liveMetrics.effectiveAbvPercent.toFixed(1)}% ABV</Text>
        </View>
        <View style={styles.liveDivider} />
        <View style={styles.liveCol}>
          <Text style={styles.liveLabel}>Calories</Text>
          <Text style={[styles.liveVal, { color: COLORS.calories }, TABULAR_NUMS]}>
            {formatKcal(liveMetrics.totalCalories)}
          </Text>
          <Text style={styles.liveSub}>
            {formatKcal(liveMetrics.alcoholCalories)}+{formatKcal(liveMetrics.mixerCalories)}
          </Text>
        </View>
      </View>

      {/* Drink Name */}
      <Text style={styles.fieldLabel}>Drink Name</Text>
      <TextInput
        value={drinkName}
        onChangeText={setDrinkName}
        placeholder="e.g., Gin & Tonic"
        placeholderTextColor={COLORS.textMuted}
        style={styles.nameInput}
      />

      {/* Editable Per-Ingredient Rows */}
      <View style={styles.ingHeaderRow}>
        <Text style={styles.sectionMini}>INGREDIENTS ({rows.length})</Text>
        <Pressable accessibilityRole="button" onPress={addRow} style={styles.addIngBtn}>
          <Ionicons name="add" size={16} color={COLORS.liquid} />
          <Text style={styles.addIngText}>Add Ingredient</Text>
        </Pressable>
      </View>

      {rows.length === 0 ? (
        <View style={styles.emptyIngCard}>
          <Ionicons name="alert-circle-outline" size={20} color={COLORS.alcohol} />
          <Text style={styles.emptyIngText}>
            No ingredients detected. Tap &ldquo;Add Ingredient&rdquo; above or retake the photo with clearer lighting.
          </Text>
        </View>
      ) : (
        <View style={styles.ingList}>
          {rows.map((row) => (
            <View key={row.id} style={styles.ingCard}>
              <View style={styles.ingTopRow}>
                <TextInput
                  value={row.name}
                  onChangeText={(txt) => updateRow(row.id, { name: txt })}
                  placeholder="Ingredient name"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.ingNameInput}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove ingredient"
                  onPress={() => removeRow(row.id)}
                  style={styles.removeBtn}
                >
                  <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                </Pressable>
              </View>

              <View style={styles.ingFieldsRow}>
                <View style={styles.ingFieldCol}>
                  <Text style={styles.ingFieldLabel}>Volume (ml)</Text>
                  <TextInput
                    value={row.volumeText}
                    onChangeText={(txt) => updateRow(row.id, { volumeText: txt })}
                    keyboardType="decimal-pad"
                    style={[styles.ingNumInput, { borderColor: COLORS.liquidBorder }, TABULAR_NUMS]}
                  />
                </View>
                <View style={styles.ingFieldCol}>
                  <Text style={styles.ingFieldLabel}>ABV % (0–96)</Text>
                  <TextInput
                    value={row.abvText}
                    onChangeText={(txt) => updateRow(row.id, { abvText: txt })}
                    keyboardType="decimal-pad"
                    style={[styles.ingNumInput, { borderColor: COLORS.alcoholBorder }, TABULAR_NUMS]}
                  />
                </View>
                <View style={styles.ingFieldCol}>
                  <Text style={styles.ingFieldLabel}>Mixer kcal</Text>
                  <TextInput
                    value={row.mixerKcalText}
                    onChangeText={(txt) => updateRow(row.id, { mixerKcalText: txt })}
                    keyboardType="decimal-pad"
                    style={[styles.ingNumInput, { borderColor: COLORS.caloriesBorder }, TABULAR_NUMS]}
                  />
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Save to My Drinks toggle */}
      <View style={styles.toggleRow}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={styles.toggleTitle}>Save to My Drinks</Text>
          <Text style={styles.toggleSub}>
            Keep as a reusable 1-tap drink in your offline SQLite catalog.
            {initialData.barcode ? ' Verified values also update your local barcode cache.' : ''}
          </Text>
        </View>
        <Switch
          value={saveToMyDrinks}
          onValueChange={(val) => {
            triggerLightHaptic();
            setSaveToMyDrinks(val);
          }}
          trackColor={{ false: '#27272A', true: COLORS.alcoholBorder }}
          thumbColor={saveToMyDrinks ? COLORS.alcohol : '#9CA3AF'}
        />
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancelBtn}>
          <Text style={styles.cancelText}>Back</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={!canSubmit}
          onPress={() =>
            onConfirm({
              drinkName: drinkName.trim() || 'Scanned Drink',
              volumeMl: liveMetrics.totalVolumeMl,
              abvPercent: Math.min(96, Math.max(0, liveMetrics.effectiveAbvPercent)),
              mixerCalories: liveMetrics.mixerCalories,
              saveToMyDrinks,
              ingredients: numericIngredients.filter((i) => i.estimatedVolumeMl > 0),
              barcode: initialData.barcode ?? null,
              source: initialData.source,
              imageUrl:
                initialData.imageUri && /^https?:\/\//i.test(initialData.imageUri)
                  ? initialData.imageUri
                  : null,
            })
          }
          style={[styles.confirmBtn, !canSubmit && { opacity: 0.45 }]}
        >
          <Ionicons name="checkmark" size={18} color={COLORS.textInverse} />
          <Text style={styles.confirmText}>
            {saving ? 'Saving…' : 'Confirm & Log Drink'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: SPACING.xxl,
  },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.alcoholDim,
    borderWidth: 1,
    borderColor: COLORS.alcohol,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    marginBottom: SPACING.md,
  },
  demoBannerText: {
    color: COLORS.alcohol,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    flex: 1,
    lineHeight: 17,
  },
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.alcoholDim,
    borderWidth: 1,
    borderColor: COLORS.alcoholBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    marginBottom: SPACING.md,
  },
  warnBannerText: {
    color: COLORS.alcohol,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    lineHeight: 17,
  },
  inlineAiLink: {
    marginTop: 6,
  },
  inlineAiLinkText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  previewRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  thumb: {
    width: 74,
    height: 74,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
  },
  thumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewMeta: {
    flex: 1,
    justifyContent: 'center',
  },
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 5,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    maxWidth: '100%',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  confidenceNote: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    lineHeight: 17,
  },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  barcodeText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.liquidBorder,
    backgroundColor: COLORS.liquidDim,
  },
  refreshText: {
    color: COLORS.liquid,
    fontSize: 10,
    fontWeight: '700',
  },
  liveCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xs,
    marginBottom: SPACING.md,
  },
  liveCol: {
    flex: 1,
    alignItems: 'center',
  },
  liveDivider: {
    width: 1,
    backgroundColor: COLORS.border,
  },
  liveLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  liveVal: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 2,
  },
  liveSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    marginBottom: 6,
  },
  nameInput: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
    paddingHorizontal: SPACING.md,
    minHeight: TOUCH_TARGET,
    marginBottom: SPACING.md,
  },
  ingHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  sectionMini: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  addIngBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    minHeight: 36,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.liquidBorder,
    backgroundColor: COLORS.liquidDim,
  },
  addIngText: {
    color: COLORS.liquid,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyIngCard: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.alcoholBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: SPACING.md,
  },
  emptyIngText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    lineHeight: 18,
  },
  ingList: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  ingCard: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  ingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: SPACING.sm,
  },
  ingNameInput: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.sm,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    paddingHorizontal: 10,
    minHeight: 42,
  },
  removeBtn: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    backgroundColor: COLORS.dangerDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ingFieldsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  ingFieldCol: {
    flex: 1,
  },
  ingFieldLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 4,
  },
  ingNumInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    textAlign: 'center',
    minHeight: 42,
    paddingHorizontal: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  toggleTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  toggleSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  cancelBtn: {
    minHeight: 50,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.alcohol,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
});
