import React, { useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { createCustomDrink, deleteCustomDrink } from '../../src/db/repository';
import { CATEGORY_LABELS, type DrinkCategory } from '../../src/db/seedDrinks';
import type { DrinkRecord } from '../../src/db/types';
import {
  triggerDeleteHaptic,
  triggerLightHaptic,
  triggerSuccessHaptic,
} from '../../src/services/haptics';
import {
  calculateDrinkMetrics,
  formatKcal,
  formatVolume,
  ozToMl,
} from '../../src/utils/calculations';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TABULAR_NUMS, TOUCH_TARGET } from '../../src/utils/theme';
import { DrinkIcon } from '../../src/components/DrinkIcon';

type FilterKey = 'all' | 'custom' | DrinkCategory;

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'custom', label: 'My Drinks' },
  { key: 'spirit', label: 'Spirits' },
  { key: 'beer', label: 'Beer' },
  { key: 'wine', label: 'Wine' },
  { key: 'cocktail', label: 'Cocktails' },
];

export default function DrinksScreen() {
  const insets = useSafeAreaInsets();
  const { drinks, settings, openLogModal, bumpDataVersion } = useApp();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [createVisible, setCreateVisible] = useState(false);

  // Create custom drink form
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<DrinkCategory>('cocktail');
  const [newVolume, setNewVolume] = useState(settings.volumeUnit === 'oz' ? '6' : '180');
  const [newAbv, setNewAbv] = useState('12');
  const [newMixerKcal, setNewMixerKcal] = useState('40');

  React.useEffect(() => {
    if (!createVisible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setCreateVisible(false);
      return true;
    });
    return () => sub.remove();
  }, [createVisible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return drinks.filter((d) => {
      if (filter === 'custom' && !d.isCustom) return false;
      if (filter !== 'all' && filter !== 'custom' && d.category !== filter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.aliases.toLowerCase().includes(q)
      );
    });
  }, [drinks, query, filter]);

  const handleSaveCustom = async () => {
    if (!newName.trim()) {
      Alert.alert('Name Required', 'Enter a drink name to save it to your catalog.');
      return;
    }
    const rawVol = Number(newVolume);
    const volMl = settings.volumeUnit === 'oz' ? ozToMl(rawVol) : rawVol;
    const abv = Number(newAbv);
    const mixer = Number(newMixerKcal);

    if (!Number.isFinite(volMl) || volMl <= 0) {
      Alert.alert('Invalid Volume', 'Enter a serving volume greater than 0.');
      return;
    }
    if (!Number.isFinite(abv) || abv < 0 || abv > 100) {
      Alert.alert('Invalid ABV', 'Enter an ABV percentage between 0 and 100.');
      return;
    }

    const created = await createCustomDrink({
      name: newName.trim(),
      category: newCategory,
      defaultVolumeMl: volMl,
      defaultAbvPercent: abv,
      mixerCaloriesPerServing: Number.isFinite(mixer) && mixer >= 0 ? mixer : 0,
      servingPresets: [
        { label: 'Half', volumeMl: Math.max(15, Math.round(volMl * 0.5)) },
        { label: 'Standard', volumeMl: Math.round(volMl) },
        { label: 'Double', volumeMl: Math.round(volMl * 2) },
      ],
      aliases: 'custom',
    });

    triggerSuccessHaptic();
    await bumpDataVersion();
    setCreateVisible(false);
    setNewName('');
    openLogModal({ drink: created });
  };

  const handleDeleteCustom = (drink: DrinkRecord) => {
    Alert.alert('Delete Custom Drink', `Remove "${drink.name}" from My Drinks?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          triggerDeleteHaptic();
          await deleteCustomDrink(drink.id);
          await bumpDataVersion();
        },
      },
    ]);
  };

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Drinks</Text>
          <Text style={styles.subtitle}>{drinks.length} offline presets & custom drinks</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            triggerLightHaptic();
            setCreateVisible(true);
          }}
          style={styles.newBtn}
        >
          <Ionicons name="add" size={18} color={COLORS.textInverse} />
          <Text style={styles.newBtnText}>New</Text>
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={COLORS.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search spirits, beers, wines, cocktails…"
          placeholderTextColor={COLORS.textMuted}
          style={styles.searchInput}
          autoCorrect={false}
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filtersScroll}
        contentContainerStyle={styles.filtersRow}
      >
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => {
                triggerLightHaptic();
                setFilter(f.key);
              }}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const m = calculateDrinkMetrics({
            volumeMlPerUnit: item.defaultVolumeMl,
            abvPercent: item.defaultAbvPercent,
            mixerCaloriesPerUnit: item.mixerCaloriesPerServing,
            quantity: 1,
            standardDrinkGrams: settings.standardDrinkGrams,
          });
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                triggerLightHaptic();
                openLogModal({ drink: item });
              }}
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            >
              <DrinkIcon category={item.category} size={38} />
              <View style={styles.cardBody}>
                <View style={styles.nameRow}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {item.isCustom ? (
                    <View style={styles.customBadge}>
                      <Text style={styles.customBadgeText}>Custom</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.meta, TABULAR_NUMS]} numberOfLines={1}>
                  {formatVolume(item.defaultVolumeMl, settings.volumeUnit, 0)} · {item.defaultAbvPercent}% ABV ·{' '}
                  <Text style={{ color: COLORS.alcohol }}>
                    {formatVolume(m.pureAlcoholMl, settings.volumeUnit)} pure
                  </Text>
                  {' · '}
                  <Text style={{ color: COLORS.calories }}>
                    {formatKcal(m.totalCalories)} kcal
                  </Text>
                </Text>
              </View>

              {item.isCustom ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.name}`}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleDeleteCustom(item);
                  }}
                  style={styles.deleteIconBtn}
                >
                  <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
                </Pressable>
              ) : (
                <Ionicons name="add-circle-outline" size={22} color={COLORS.alcohol} />
              )}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No drinks match this filter.</Text>
          </View>
        }
      />

      {/* Create Custom Drink Modal */}
      <Modal
        visible={createVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setCreateVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ width: '100%' }}
          >
            <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>New Custom Drink</Text>
                <Pressable onPress={() => setCreateVisible(false)} style={styles.closeBtn}>
                  <Ionicons name="close" size={22} color={COLORS.textSecondary} />
                </Pressable>
              </View>

              <Text style={styles.formLabel}>Name</Text>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="e.g., Spicy Paloma"
                placeholderTextColor={COLORS.textMuted}
                style={styles.formInput}
              />

              <Text style={styles.formLabel}>Category</Text>
              <View style={styles.catRow}>
                {(['spirit', 'beer', 'wine', 'cocktail'] as DrinkCategory[]).map((c) => {
                  const active = newCategory === c;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => setNewCategory(c)}
                      style={[styles.catChip, active && styles.catChipActive]}
                    >
                      <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                        {CATEGORY_LABELS[c].split(' ')[0]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.row3}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.formLabel}>Vol ({settings.volumeUnit})</Text>
                  <TextInput
                    value={newVolume}
                    onChangeText={setNewVolume}
                    keyboardType="decimal-pad"
                    style={[styles.formInput, TABULAR_NUMS, { textAlign: 'center' }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.formLabel}>ABV (%)</Text>
                  <TextInput
                    value={newAbv}
                    onChangeText={setNewAbv}
                    keyboardType="decimal-pad"
                    style={[styles.formInput, TABULAR_NUMS, { textAlign: 'center' }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.formLabel}>Mixer kcal</Text>
                  <TextInput
                    value={newMixerKcal}
                    onChangeText={setNewMixerKcal}
                    keyboardType="numeric"
                    style={[styles.formInput, TABULAR_NUMS, { textAlign: 'center' }]}
                  />
                </View>
              </View>

              <Pressable onPress={handleSaveCustom} style={styles.saveCustomBtn}>
                <Text style={styles.saveCustomText}>Save & Log Drink</Text>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    marginTop: 1,
  },
  newBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.alcohol,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  newBtnText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: SPACING.lg,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: TOUCH_TARGET,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
  },
  filtersScroll: {
    flexGrow: 0,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  filtersRow: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  filterChip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.alcoholDim,
    borderColor: COLORS.alcohol,
  },
  filterText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  filterTextActive: {
    color: COLORS.alcohol,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxl,
    gap: SPACING.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  cardPressed: {
    backgroundColor: COLORS.cardElevated,
    borderColor: COLORS.borderStrong,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    flexShrink: 1,
  },
  customBadge: {
    backgroundColor: COLORS.liquidDim,
    borderWidth: 1,
    borderColor: COLORS.liquidBorder,
    borderRadius: RADIUS.xs,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  customBadgeText: {
    color: COLORS.liquid,
    fontSize: 10,
    fontWeight: '700',
  },
  meta: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 3,
  },
  deleteIconBtn: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    padding: SPACING.xxl,
    alignItems: 'center',
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.base,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: SPACING.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  closeBtn: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formLabel: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    marginBottom: 6,
  },
  formInput: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    paddingHorizontal: SPACING.md,
    minHeight: TOUCH_TARGET,
    marginBottom: SPACING.md,
  },
  catRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    marginBottom: SPACING.md,
  },
  catChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catChipActive: {
    backgroundColor: COLORS.alcoholDim,
    borderColor: COLORS.alcohol,
  },
  catChipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  catChipTextActive: {
    color: COLORS.alcohol,
    fontWeight: '700',
  },
  row3: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  saveCustomBtn: {
    minHeight: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.alcohol,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.sm,
  },
  saveCustomText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
});
