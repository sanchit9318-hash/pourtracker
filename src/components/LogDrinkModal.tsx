import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import {
  createCustomDrink,
  createDrinkLog,
  deleteDrinkLog,
  updateDrinkLog,
  upsertBarcodeCache,
} from '../db/repository';
import type { DrinkCategory, ServingPreset } from '../db/seedDrinks';
import type { BarcodeSource, DrinkRecord } from '../db/types';
import { lookupBarcode, type ParsedBarcodeDrink } from '../services/barcodeLookup';
import {
  captureDrinkPhoto,
  compressDrinkImageUri,
  ImagePermissionError,
  pickDrinkPhotoFromGallery,
  type ImageSourceType,
} from '../services/imageProcessor';
import { getGeminiApiKey, getGeminiModel } from '../services/secureKeys';
import { analyzeDrinkPhoto, VisionScanError } from '../services/visionScanner';
import {
  triggerDeleteHaptic,
  triggerLightHaptic,
  triggerSuccessHaptic,
} from '../services/haptics';
import {
  calculateDrinkMetrics,
  formatKcal,
  formatStdDrinks,
  formatVolume,
  mlToOz,
  ozToMl,
  scaleMixerCalories,
} from '../utils/calculations';
import { formatShortDate, formatShortTime } from '../utils/dateUtils';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TABULAR_NUMS, TOUCH_TARGET } from '../utils/theme';
import { BarcodeScannerSheet } from './BarcodeScannerSheet';
import { DrinkIcon } from './DrinkIcon';
import { RecentFrequentStrip } from './RecentFrequentStrip';
import {
  ScanReviewSheet,
  type ReviewSourceBadge,
  type ScanReviewInitialData,
} from './ScanReviewSheet';

type ModalMode = 'pick' | 'configure' | 'barcode' | 'scanReview';

export function LogDrinkModal() {
  const insets = useSafeAreaInsets();
  const {
    logModalState,
    closeLogModal,
    settings,
    drinks,
    recentFrequentDrinks,
    geminiConfigured,
    geminiModel,
    bumpDataVersion,
  } = useApp();

  const { visible, drink: initialDrink, editLog, startWithScanner } = logModalState;
  const isEditing = Boolean(editLog);

  const [mode, setMode] = useState<ModalMode>('pick');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDrink, setSelectedDrink] = useState<DrinkRecord | null>(null);
  const [cameFromPicker, setCameFromPicker] = useState(false);

  // Configure fields
  const [drinkName, setDrinkName] = useState('');
  const [category, setCategory] = useState<DrinkCategory>('spirit');
  const [volumeMl, setVolumeMl] = useState(45);
  const [volumeText, setVolumeText] = useState('45');
  const [abvPercent, setAbvPercent] = useState(40);
  const [abvText, setAbvText] = useState('40');
  const [baseVolumeMl, setBaseVolumeMl] = useState(45);
  const [baseMixerKcal, setBaseMixerKcal] = useState(0);
  const [mixerKcalText, setMixerKcalText] = useState('0');
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [consumedAt, setConsumedAt] = useState<number>(Date.now());
  const [presets, setPresets] = useState<ServingPreset[]>([]);

  // Native date/time picker state
  const [pickerTarget, setPickerTarget] = useState<'date' | 'time' | null>(null);

  // Unified AI / Barcode scanner state (base64 is never stored in React state)
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastAiSource, setLastAiSource] = useState<ImageSourceType>('camera');
  const lastCapturedUriRef = useRef<string | null>(null);
  const pendingBarcodeRef = useRef<string | null>(null);
  const [reviewData, setReviewData] = useState<ScanReviewInitialData | null>(null);
  const [reviewKey, setReviewKey] = useState(0);
  const [refreshingWeb, setRefreshingWeb] = useState(false);
  const [saving, setSaving] = useState(false);

  const volumeUnit = settings.volumeUnit;

  const formatVolumeForInput = (ml: number): string => {
    if (volumeUnit === 'oz') {
      return mlToOz(ml).toFixed(1).replace(/\.0$/, '');
    }
    return String(Math.round(ml));
  };

  const applyDrinkSelection = (d: DrinkRecord, fromPicker: boolean) => {
    setSelectedDrink(d);
    setDrinkName(d.name);
    setCategory(d.category);
    setVolumeMl(d.defaultVolumeMl);
    setVolumeText(formatVolumeForInput(d.defaultVolumeMl));
    setAbvPercent(d.defaultAbvPercent);
    setAbvText(String(d.defaultAbvPercent));
    setBaseVolumeMl(d.defaultVolumeMl);
    setBaseMixerKcal(d.mixerCaloriesPerServing);
    setMixerKcalText(String(Math.round(d.mixerCaloriesPerServing)));
    setQuantity(1);
    setNote('');
    setConsumedAt(Date.now());
    setPresets(d.servingPresets);
    setCameFromPicker(fromPicker);
    setMode('configure');
  };

  useEffect(() => {
    if (!visible) return;
    setScanError(null);
    setReviewData(null);
    setScanning(false);
    setRefreshingWeb(false);
    setSaving(false);
    setPickerTarget(null);
    setSearchQuery('');
    lastCapturedUriRef.current = null;
    pendingBarcodeRef.current = null;

    if (editLog) {
      const matched = drinks.find((d) => d.id === editLog.drinkId) ?? null;
      setSelectedDrink(matched);
      setDrinkName(editLog.drinkName);
      setCategory(editLog.category);
      setVolumeMl(editLog.volumeMl);
      setVolumeText(formatVolumeForInput(editLog.volumeMl));
      setAbvPercent(editLog.abvPercent);
      setAbvText(String(editLog.abvPercent));
      setBaseVolumeMl(editLog.volumeMl);
      setBaseMixerKcal(editLog.mixerCalories);
      setMixerKcalText(String(Math.round(editLog.mixerCalories)));
      setQuantity(editLog.quantity);
      setNote(editLog.note);
      setConsumedAt(editLog.consumedAt);
      setPresets(
        matched?.servingPresets ?? [{ label: 'Current', volumeMl: Math.round(editLog.volumeMl) }]
      );
      setCameFromPicker(false);
      setMode('configure');
    } else if (initialDrink) {
      applyDrinkSelection(initialDrink, false);
    } else if (startWithScanner) {
      setMode('barcode');
    } else {
      setSelectedDrink(null);
      setCameFromPicker(false);
      setMode('pick');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, editLog, initialDrink, startWithScanner]);

  const handleBackAction = () => {
    if (pickerTarget) {
      setPickerTarget(null);
      return true;
    }
    if (mode === 'scanReview') {
      setReviewData(null);
      setMode('pick');
      return true;
    }
    if (mode === 'barcode') {
      setMode('pick');
      return true;
    }
    if (mode === 'configure' && cameFromPicker && !isEditing) {
      setMode('pick');
      return true;
    }
    closeLogModal();
    return true;
  };

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', handleBackAction);
    return () => sub.remove();
  });

  const filteredDrinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return drinks;
    return drinks.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.aliases.toLowerCase().includes(q)
    );
  }, [drinks, searchQuery]);

  const parsedMixerKcal = useMemo(() => {
    const n = Number(mixerKcalText);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }, [mixerKcalText]);

  const liveMetrics = useMemo(
    () =>
      calculateDrinkMetrics({
        volumeMlPerUnit: volumeMl,
        abvPercent,
        mixerCaloriesPerUnit: parsedMixerKcal,
        quantity,
        standardDrinkGrams: settings.standardDrinkGrams,
      }),
    [volumeMl, abvPercent, parsedMixerKcal, quantity, settings.standardDrinkGrams]
  );

  const handleSelectPreset = (preset: ServingPreset) => {
    triggerLightHaptic();
    setVolumeMl(preset.volumeMl);
    setVolumeText(formatVolumeForInput(preset.volumeMl));
    const scaled = scaleMixerCalories(baseMixerKcal, baseVolumeMl, preset.volumeMl);
    setMixerKcalText(String(Math.round(scaled)));
  };

  const handleVolumeChange = (text: string) => {
    setVolumeText(text);
    const num = Number(text);
    if (Number.isFinite(num) && num >= 0) {
      const nextMl = volumeUnit === 'oz' ? ozToMl(num) : num;
      setVolumeMl(nextMl);
      const scaled = scaleMixerCalories(baseMixerKcal, baseVolumeMl, nextMl);
      setMixerKcalText(String(Math.round(scaled)));
    }
  };

  const handleAbvChange = (text: string) => {
    setAbvText(text);
    const num = Number(text);
    if (Number.isFinite(num) && num >= 0 && num <= 100) {
      setAbvPercent(num);
    }
  };

  const handleDateTimePicked = (event: DateTimePickerEvent, selected?: Date) => {
    const currentTarget = pickerTarget;
    if (Platform.OS === 'android') {
      setPickerTarget(null);
    }
    if (event.type === 'dismissed' || !selected || !currentTarget) return;

    const current = new Date(consumedAt);
    if (currentTarget === 'date') {
      current.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    } else {
      current.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }
    setConsumedAt(current.getTime());
  };

  const handleSaveEntry = async () => {
    if (volumeMl <= 0) {
      Alert.alert('Invalid Volume', 'Please enter a drink volume greater than 0.');
      return;
    }
    setSaving(true);
    try {
      if (isEditing && editLog) {
        await updateDrinkLog({
          id: editLog.id,
          drinkName: drinkName.trim() || 'Drink',
          category,
          volumeMl,
          abvPercent,
          mixerCalories: parsedMixerKcal,
          quantity,
          note,
          consumedAt,
        });
      } else {
        await createDrinkLog({
          drinkId: selectedDrink?.id ?? null,
          drinkName: drinkName.trim() || 'Drink',
          category,
          volumeMl,
          abvPercent,
          mixerCalories: parsedMixerKcal,
          quantity,
          note,
          consumedAt,
        });
      }
      triggerLightHaptic();
      await bumpDataVersion();
      closeLogModal();
    } catch (err) {
      Alert.alert('Save Error', err instanceof Error ? err.message : 'Could not save entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = () => {
    if (!editLog) return;
    Alert.alert('Delete Drink', `Remove "${editLog.drinkName}" from your log?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          triggerDeleteHaptic();
          await deleteDrinkLog(editLog.id);
          await bumpDataVersion();
          closeLogModal();
        },
      },
    ]);
  };

  const openManualReview = (prefill?: {
    barcode?: string | null;
    drinkName?: string;
    estimatedVolumeMl?: number;
  }) => {
    const vol = prefill?.estimatedVolumeMl ?? 330;
    pendingBarcodeRef.current = prefill?.barcode ?? null;
    setScanError(null);
    setReviewData({
      drinkName: prefill?.drinkName || 'Custom Drink',
      ingredients: [
        {
          name: prefill?.drinkName || 'Drink',
          estimatedVolumeMl: vol,
          abvPercent: 5,
          mixerCalories: 0,
        },
      ],
      confidence: 'medium',
      confidenceNote: prefill?.barcode
        ? 'Enter label details below — saved values will cache offline for this barcode.'
        : 'Enter drink volume, ABV%, and non-alcohol mixer calories manually.',
      source: 'manual',
      barcode: prefill?.barcode ?? null,
      imageUri: null,
    });
    setReviewKey((k) => k + 1);
    setMode('scanReview');
  };

  const runGeminiScanFlow = async (
    source: ImageSourceType,
    options?: { reuseLastUri?: boolean; attachBarcode?: string }
  ) => {
    if (options?.attachBarcode) {
      pendingBarcodeRef.current = options.attachBarcode;
    }
    setLastAiSource(source);
    setScanError(null);
    setScanning(true);
    setMode('pick');

    try {
      let localUri: string;
      let base64Payload: string;

      if (options?.reuseLastUri && lastCapturedUriRef.current) {
        const recompressed = await compressDrinkImageUri(lastCapturedUriRef.current);
        localUri = recompressed.uri;
        base64Payload = recompressed.base64;
      } else {
        const captured =
          source === 'camera' ? await captureDrinkPhoto() : await pickDrinkPhotoFromGallery();
        if (!captured) {
          setScanning(false);
          return;
        }
        localUri = captured.uri;
        base64Payload = captured.base64;
        lastCapturedUriRef.current = localUri;
      }

      const [apiKey, model] = await Promise.all([getGeminiApiKey(), getGeminiModel()]);
      const result = await analyzeDrinkPhoto({
        base64Jpeg: base64Payload,
        apiKey,
        model,
      });
      // Release temporary base64 reference immediately after request completes
      base64Payload = '';

      setReviewData({
        drinkName: result.drinkName,
        ingredients: result.ingredients,
        confidence: result.confidence,
        confidenceNote: result.confidenceNote,
        source: result.isDemo ? 'demo' : 'gemini_vision',
        imageUri: localUri,
        barcode: pendingBarcodeRef.current,
        modelLabel: result.isDemo ? undefined : result.modelUsed,
      });
      setReviewKey((k) => k + 1);
      triggerSuccessHaptic();
      setMode('scanReview');
    } catch (err) {
      if (err instanceof ImagePermissionError) {
        if (err.permanentlyDenied) {
          Alert.alert('Permission Required', err.message, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]);
        } else {
          setScanError(err.message);
        }
      } else if (err instanceof VisionScanError) {
        // Never fall back to demo mode silently when a key is saved
        setScanError(err.message);
      } else {
        setScanError(err instanceof Error ? err.message : 'Failed to scan drink photo.');
      }
    } finally {
      setScanning(false);
    }
  };

  const handleBarcodeFound = (drink: ParsedBarcodeDrink) => {
    pendingBarcodeRef.current = drink.barcode;
    setScanError(null);
    setReviewData({
      drinkName: drink.drinkName,
      ingredients: [
        {
          name: drink.drinkName,
          estimatedVolumeMl: drink.estimatedVolumeMl,
          abvPercent: drink.abvPercent,
          mixerCalories: drink.mixerCalories,
        },
      ],
      confidence: drink.confidence,
      confidenceNote: drink.confidenceNote,
      source: drink.source,
      imageUri: drink.imageUrl,
      barcode: drink.barcode,
      missingAbvWarning: drink.missingAbvWarning,
    });
    setReviewKey((k) => k + 1);
    setMode('scanReview');
  };

  const handleRefreshBarcodeFromWeb = async (barcode: string) => {
    setRefreshingWeb(true);
    try {
      const res = await lookupBarcode(barcode, { forceRefresh: true });
      if (res.found) {
        triggerSuccessHaptic();
        handleBarcodeFound(res.drink);
      } else {
        Alert.alert('Refresh Failed', res.message);
      }
    } finally {
      setRefreshingWeb(false);
    }
  };

  const handleConfirmReview = async (payload: {
    drinkName: string;
    volumeMl: number;
    abvPercent: number;
    mixerCalories: number;
    saveToMyDrinks: boolean;
    ingredients: ScanReviewInitialData['ingredients'];
    barcode: string | null;
    source: ReviewSourceBadge;
    imageUrl: string | null;
  }) => {
    setSaving(true);
    try {
      const inferredCategory: DrinkCategory =
        payload.ingredients.length > 1
          ? 'cocktail'
          : payload.abvPercent >= 25
            ? 'spirit'
            : payload.abvPercent >= 10
              ? 'wine'
              : 'beer';

      let drinkId: string | null = null;
      if (payload.saveToMyDrinks) {
        const created = await createCustomDrink({
          name: payload.drinkName,
          category: inferredCategory,
          defaultVolumeMl: payload.volumeMl,
          defaultAbvPercent: payload.abvPercent,
          mixerCaloriesPerServing: payload.mixerCalories,
          servingPresets: [
            { label: 'Half', volumeMl: Math.max(15, Math.round(payload.volumeMl * 0.5)) },
            { label: 'Saved', volumeMl: Math.round(payload.volumeMl) },
            { label: 'Double', volumeMl: Math.round(payload.volumeMl * 2) },
          ],
          ingredients: payload.ingredients,
          aliases: `${payload.source} custom${payload.barcode ? ` ${payload.barcode}` : ''}`,
        });
        drinkId = created.id;
      }

      // Persist user-verified / Gemini-scanned barcode entry into offline SQLite cache
      if (payload.barcode && payload.volumeMl > 0) {
        const mixerPer100 = (payload.mixerCalories / payload.volumeMl) * 100;
        const cacheSource: BarcodeSource =
          payload.source === 'gemini_vision'
            ? 'gemini_vision'
            : payload.source === 'open_food_facts'
              ? 'user_verified'
              : 'user_verified';
        await upsertBarcodeCache({
          barcode: payload.barcode,
          drinkName: payload.drinkName,
          defaultVolumeMl: payload.volumeMl,
          abvPercent: payload.abvPercent,
          mixerKcalPer100ml: mixerPer100,
          imageUrl: payload.imageUrl,
          rawSource: cacheSource,
        });
      }

      const logNote =
        payload.source === 'demo'
          ? 'AI demo mode estimate'
          : payload.source === 'gemini_vision'
            ? 'Scanned with Gemini Vision'
            : payload.source === 'open_food_facts' || payload.source === 'local_cache'
              ? `Barcode #${payload.barcode ?? ''}`
              : payload.barcode
                ? `Manual · Barcode #${payload.barcode}`
                : '';

      await createDrinkLog({
        drinkId,
        drinkName: payload.drinkName,
        category: inferredCategory,
        volumeMl: payload.volumeMl,
        abvPercent: payload.abvPercent,
        mixerCalories: payload.mixerCalories,
        quantity: 1,
        note: logNote,
        consumedAt: Date.now(),
      });

      triggerLightHaptic();
      pendingBarcodeRef.current = null;
      lastCapturedUriRef.current = null;
      await bumpDataVersion();
      closeLogModal();
    } catch (err) {
      Alert.alert('Save Error', err instanceof Error ? err.message : 'Could not save scanned drink.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={mode !== 'barcode'}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        handleBackAction();
      }}
    >
      {mode === 'barcode' ? (
        <BarcodeScannerSheet
          isActive={visible && mode === 'barcode'}
          onClose={() => setMode('pick')}
          onFound={handleBarcodeFound}
          onSwitchToAiScan={(barcode) => {
            runGeminiScanFlow('camera', { attachBarcode: barcode });
          }}
          onManualEntry={(prefill) => openManualReview(prefill)}
        />
      ) : (
        <View style={styles.backdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={[styles.sheetWrap, { paddingTop: Math.max(insets.top + 12, 28) }]}
          >
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
              <View style={styles.handle} />

              {/* Sheet Header */}
              <View style={styles.header}>
                {mode === 'scanReview' || (mode === 'configure' && cameFromPicker && !isEditing) ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    onPress={handleBackAction}
                    style={styles.headerIconBtn}
                  >
                    <Ionicons name="chevron-back" size={22} color={COLORS.textPrimary} />
                  </Pressable>
                ) : (
                  <View style={styles.headerIconPlaceholder} />
                )}

                <Text style={styles.headerTitle} numberOfLines={1}>
                  {mode === 'scanReview'
                    ? 'Confirm Drink'
                    : mode === 'configure'
                      ? isEditing
                        ? 'Edit Entry'
                        : drinkName
                      : 'Log Drink'}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={closeLogModal}
                  style={styles.headerIconBtn}
                >
                  <Ionicons name="close" size={22} color={COLORS.textSecondary} />
                </Pressable>
              </View>

              {/* MODE 1: QUICK PICK + DUAL SCANNERS */}
              {mode === 'pick' ? (
                <View style={{ flex: 1 }}>
                  {/* Prominent Free Barcode Scanner Button */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Scan Barcode Free"
                    onPress={() => {
                      triggerLightHaptic();
                      setScanError(null);
                      setMode('barcode');
                    }}
                    style={({ pressed }) => [
                      styles.barcodeCta,
                      pressed && styles.barcodeCtaPressed,
                    ]}
                  >
                    <View style={styles.barcodeIconBox}>
                      <Ionicons name="barcode-outline" size={24} color={COLORS.liquid} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.barcodeCtaTitle}>Scan Barcode (Free)</Text>
                      <Text style={styles.barcodeCtaSub}>
                        Instant lookup · Open Food Facts + offline cache
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={COLORS.liquid} />
                  </Pressable>

                  {/* Gemini Vision AI Photo Scanner Card */}
                  <View style={styles.scannerBanner}>
                    <View style={styles.scannerTitleRow}>
                      <Ionicons name="sparkles-outline" size={18} color={COLORS.alcohol} />
                      <Text style={styles.scannerTitle}>Scan Drink / Ingredients (AI)</Text>
                      <View
                        style={[
                          styles.modeTag,
                          geminiConfigured ? styles.modeTagLive : styles.modeTagDemo,
                        ]}
                      >
                        <Text
                          style={[
                            styles.modeTagText,
                            { color: geminiConfigured ? COLORS.success : COLORS.alcohol },
                          ]}
                        >
                          {geminiConfigured ? 'GEMINI' : 'DEMO'}
                        </Text>
                      </View>
                    </View>

                    {scanning ? (
                      <View style={styles.scanningRow}>
                        <ActivityIndicator size="small" color={COLORS.alcohol} />
                        <Text style={styles.scanningText}>
                          Compressing photo & analyzing with {geminiConfigured ? geminiModel : 'demo'}…
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.scannerBtns}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => runGeminiScanFlow('camera')}
                          style={({ pressed }) => [
                            styles.scanBtnPrimary,
                            pressed && { opacity: 0.85 },
                          ]}
                        >
                          <Ionicons name="camera" size={18} color={COLORS.textInverse} />
                          <Text style={styles.scanBtnPrimaryText}>Take Photo</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => runGeminiScanFlow('gallery')}
                          style={({ pressed }) => [
                            styles.scanBtnSecondary,
                            pressed && { opacity: 0.85 },
                          ]}
                        >
                          <Ionicons name="images-outline" size={18} color={COLORS.textPrimary} />
                          <Text style={styles.scanBtnSecondaryText}>Gallery</Text>
                        </Pressable>
                      </View>
                    )}

                    {/* Clear Error Card (no silent demo fallback when key is saved!) */}
                    {scanError ? (
                      <View style={styles.errorCard}>
                        <Text style={styles.errorText}>{scanError}</Text>
                        <View style={styles.errorActions}>
                          <Pressable
                            onPress={() =>
                              runGeminiScanFlow(lastAiSource, {
                                reuseLastUri: Boolean(lastCapturedUriRef.current),
                              })
                            }
                            style={styles.errorRetryBtn}
                          >
                            <Ionicons name="refresh" size={14} color={COLORS.textInverse} />
                            <Text style={styles.errorRetryText}>Retry</Text>
                          </Pressable>
                          <Pressable
                            onPress={() =>
                              openManualReview({ barcode: pendingBarcodeRef.current })
                            }
                            style={styles.errorManualBtn}
                          >
                            <Text style={styles.errorManualText}>Manual Entry</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : null}
                  </View>

                  {/* Search Input */}
                  <View style={styles.searchWrap}>
                    <Ionicons name="search" size={18} color={COLORS.textMuted} />
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder="Search beer, whiskey, gin & tonic…"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.searchInput}
                      autoCorrect={false}
                      returnKeyType="search"
                    />
                    {searchQuery.length > 0 ? (
                      <Pressable onPress={() => setSearchQuery('')} hitSlop={10}>
                        <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                      </Pressable>
                    ) : null}
                  </View>

                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingBottom: SPACING.xxl }}
                  >
                    {searchQuery.trim().length === 0 ? (
                      <View style={{ marginHorizontal: -SPACING.lg, marginBottom: SPACING.md }}>
                        <RecentFrequentStrip
                          drinks={recentFrequentDrinks}
                          volumeUnit={volumeUnit}
                          onSelect={(d) => applyDrinkSelection(d, true)}
                        />
                      </View>
                    ) : null}

                    <Text style={styles.listHeading}>
                      {searchQuery.trim()
                        ? `MATCHES (${filteredDrinks.length})`
                        : `ALL DRINKS (${filteredDrinks.length})`}
                    </Text>

                    {filteredDrinks.length === 0 ? (
                      <View style={styles.emptySearch}>
                        <Text style={styles.emptySearchText}>
                          No matching drinks found. Scan a barcode, take a photo, or try another keyword.
                        </Text>
                      </View>
                    ) : (
                      filteredDrinks.map((d) => (
                        <Pressable
                          key={d.id}
                          accessibilityRole="button"
                          onPress={() => {
                            triggerLightHaptic();
                            applyDrinkSelection(d, true);
                          }}
                          style={({ pressed }) => [
                            styles.drinkRow,
                            pressed && styles.drinkRowPressed,
                          ]}
                        >
                          <DrinkIcon category={d.category} size={36} />
                          <View style={styles.drinkInfo}>
                            <Text style={styles.drinkName} numberOfLines={1}>
                              {d.name}
                            </Text>
                            <Text style={styles.drinkMeta} numberOfLines={1}>
                              {formatVolume(d.defaultVolumeMl, volumeUnit, 0)} · {d.defaultAbvPercent}% ABV
                              {d.isCustom ? ' · Custom' : ''}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                        </Pressable>
                      ))
                    )}
                  </ScrollView>
                </View>
              ) : null}

              {/* MODE 2: CONFIGURE & CONFIRM / EDIT */}
              {mode === 'configure' ? (
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: SPACING.xxl }}
                >
                  <View style={styles.liveSummary}>
                    <View style={styles.liveStat}>
                      <Text style={styles.liveLabel}>Pure Alc</Text>
                      <Text style={[styles.liveValue, { color: COLORS.alcohol }, TABULAR_NUMS]}>
                        {formatVolume(liveMetrics.pureAlcoholMl, volumeUnit)}
                      </Text>
                      <Text style={styles.liveSub}>
                        {formatStdDrinks(liveMetrics.standardDrinks)} std
                      </Text>
                    </View>
                    <View style={styles.liveSep} />
                    <View style={styles.liveStat}>
                      <Text style={styles.liveLabel}>Liquid</Text>
                      <Text style={[styles.liveValue, { color: COLORS.liquid }, TABULAR_NUMS]}>
                        {formatVolume(liveMetrics.totalVolumeMl, volumeUnit, 0)}
                      </Text>
                      <Text style={styles.liveSub}>{abvPercent.toFixed(1)}% ABV</Text>
                    </View>
                    <View style={styles.liveSep} />
                    <View style={styles.liveStat}>
                      <Text style={styles.liveLabel}>Calories</Text>
                      <Text style={[styles.liveValue, { color: COLORS.calories }, TABULAR_NUMS]}>
                        {formatKcal(liveMetrics.totalCalories)}
                      </Text>
                      <Text style={styles.liveSub}>kcal total</Text>
                    </View>
                  </View>

                  {presets.length > 0 ? (
                    <View style={styles.sectionBlock}>
                      <Text style={styles.sectionLabel}>Serving Size</Text>
                      <View style={styles.chipRow}>
                        {presets.map((p) => {
                          const active = Math.abs(volumeMl - p.volumeMl) < 1;
                          return (
                            <Pressable
                              key={`${p.label}-${p.volumeMl}`}
                              onPress={() => handleSelectPreset(p)}
                              style={[styles.presetChip, active && styles.presetChipActive]}
                            >
                              <Text style={[styles.presetLabel, active && styles.presetLabelActive]}>
                                {p.label}
                              </Text>
                              <Text style={[styles.presetVol, active && { color: COLORS.alcohol }]}>
                                {formatVolume(p.volumeMl, volumeUnit, 0)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.fieldsRow}>
                    <View style={styles.fieldCol}>
                      <Text style={styles.sectionLabel}>Volume ({volumeUnit})</Text>
                      <TextInput
                        value={volumeText}
                        onChangeText={handleVolumeChange}
                        keyboardType="decimal-pad"
                        style={[styles.numInput, TABULAR_NUMS]}
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.sectionLabel}>ABV (%)</Text>
                      <TextInput
                        value={abvText}
                        onChangeText={handleAbvChange}
                        keyboardType="decimal-pad"
                        style={[styles.numInput, TABULAR_NUMS]}
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.sectionLabel}>Mixer kcal</Text>
                      <TextInput
                        value={mixerKcalText}
                        onChangeText={setMixerKcalText}
                        keyboardType="numeric"
                        style={[styles.numInput, TABULAR_NUMS]}
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                  </View>

                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionLabel}>Quantity</Text>
                    <View style={styles.qtyRow}>
                      {[1, 2, 3].map((q) => {
                        const active = quantity === q;
                        return (
                          <Pressable
                            key={q}
                            onPress={() => {
                              triggerLightHaptic();
                              setQuantity(q);
                            }}
                            style={[styles.qtyChip, active && styles.qtyChipActive]}
                          >
                            <Text style={[styles.qtyText, active && styles.qtyTextActive]}>
                              ×{q}
                            </Text>
                          </Pressable>
                        );
                      })}
                      <View style={styles.qtyStepper}>
                        <Pressable
                          onPress={() => {
                            triggerLightHaptic();
                            setQuantity((prev) => Math.max(1, prev - 1));
                          }}
                          style={styles.qtyStepBtn}
                        >
                          <Ionicons name="remove" size={18} color={COLORS.textPrimary} />
                        </Pressable>
                        <Text style={[styles.qtyStepVal, TABULAR_NUMS]}>{quantity}</Text>
                        <Pressable
                          onPress={() => {
                            triggerLightHaptic();
                            setQuantity((prev) => Math.min(20, prev + 1));
                          }}
                          style={styles.qtyStepBtn}
                        >
                          <Ionicons name="add" size={18} color={COLORS.textPrimary} />
                        </Pressable>
                      </View>
                    </View>
                  </View>

                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionLabel}>Date & Time</Text>
                    <View style={styles.dateRow}>
                      <Pressable onPress={() => setPickerTarget('date')} style={styles.dateChip}>
                        <Ionicons name="calendar-outline" size={16} color={COLORS.liquid} />
                        <Text style={styles.dateChipText}>{formatShortDate(consumedAt)}</Text>
                      </Pressable>
                      <Pressable onPress={() => setPickerTarget('time')} style={styles.dateChip}>
                        <Ionicons name="time-outline" size={16} color={COLORS.alcohol} />
                        <Text style={styles.dateChipText}>{formatShortTime(consumedAt)}</Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionLabel}>Note (optional · ice, dilution, brand)</Text>
                    <TextInput
                      value={note}
                      onChangeText={setNote}
                      placeholder="e.g., Large cube, light tonic, extra lime"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.textInput}
                    />
                  </View>

                  {pickerTarget ? (
                    <DateTimePicker
                      value={new Date(consumedAt)}
                      mode={pickerTarget}
                      themeVariant="dark"
                      display="default"
                      onChange={handleDateTimePicked}
                    />
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    disabled={saving}
                    onPress={handleSaveEntry}
                    style={({ pressed }) => [
                      styles.saveBtn,
                      pressed && { opacity: 0.85 },
                      saving && { opacity: 0.6 },
                    ]}
                  >
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.textInverse} />
                    <Text style={styles.saveBtnText}>
                      {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Log Drink'}
                    </Text>
                  </Pressable>

                  {isEditing ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={handleDeleteEntry}
                      style={styles.deleteBtn}
                    >
                      <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
                      <Text style={styles.deleteText}>Delete Entry</Text>
                    </Pressable>
                  ) : null}
                </ScrollView>
              ) : null}

              {/* MODE 4: UNIFIED CONFIRMATION BOTTOM SHEET */}
              {mode === 'scanReview' && reviewData ? (
                <ScanReviewSheet
                  key={reviewKey}
                  initialData={reviewData}
                  volumeUnit={volumeUnit}
                  standardDrinkGrams={settings.standardDrinkGrams}
                  saving={saving}
                  refreshingWeb={refreshingWeb}
                  onRefreshFromWeb={handleRefreshBarcodeFromWeb}
                  onSwitchToAiScan={(barcode) =>
                    runGeminiScanFlow('camera', { attachBarcode: barcode })
                  }
                  onCancel={handleBackAction}
                  onConfirm={handleConfirmReview}
                />
              ) : null}
            </View>
          </KeyboardAvoidingView>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.82)',
    justifyContent: 'flex-end',
  },
  sheetWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: SPACING.lg,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3A3A3A',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH_TARGET,
    marginBottom: SPACING.sm,
  },
  headerIconBtn: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconPlaceholder: {
    width: TOUCH_TARGET,
  },
  headerTitle: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    textAlign: 'center',
  },
  barcodeCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 58,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    marginBottom: SPACING.sm,
  },
  barcodeCtaPressed: {
    backgroundColor: COLORS.cardElevated,
    borderColor: COLORS.liquidBorder,
  },
  barcodeIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.liquidDim,
    borderWidth: 1,
    borderColor: COLORS.liquidBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barcodeCtaTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  barcodeCtaSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  scannerBanner: {
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.alcoholBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  scannerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: SPACING.sm,
  },
  scannerTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    flex: 1,
  },
  modeTag: {
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  modeTagDemo: {
    backgroundColor: COLORS.alcoholDim,
    borderColor: COLORS.alcoholBorder,
  },
  modeTagLive: {
    backgroundColor: COLORS.successDim,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  modeTagText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  scannerBtns: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  scanBtnPrimary: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.alcohol,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  scanBtnPrimaryText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  scanBtnSecondary: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.chip,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  scanBtnSecondaryText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  scanningRow: {
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scanningText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    flex: 1,
  },
  errorCard: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm + 2,
  },
  errorText: {
    color: COLORS.calories,
    fontSize: FONT_SIZE.sm,
    lineHeight: 18,
  },
  errorActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  errorRetryBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.alcohol,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  errorRetryText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  errorManualBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorManualText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: TOUCH_TARGET,
    marginBottom: SPACING.md,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    paddingVertical: 10,
  },
  listHeading: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
    marginBottom: SPACING.sm,
  },
  drinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: 10,
    paddingHorizontal: SPACING.sm,
    minHeight: 56,
    borderRadius: RADIUS.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  drinkRowPressed: {
    backgroundColor: COLORS.cardElevated,
  },
  drinkInfo: {
    flex: 1,
    minWidth: 0,
  },
  drinkName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
  },
  drinkMeta: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    marginTop: 2,
  },
  emptySearch: {
    padding: SPACING.xl,
    alignItems: 'center',
  },
  emptySearchText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.base,
    textAlign: 'center',
  },
  liveSummary: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  liveStat: {
    flex: 1,
    alignItems: 'center',
  },
  liveSep: {
    width: 1,
    backgroundColor: COLORS.border,
  },
  liveLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  liveValue: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 2,
  },
  liveSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  sectionBlock: {
    marginBottom: SPACING.md,
  },
  sectionLabel: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  presetChip: {
    minHeight: TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  presetChipActive: {
    backgroundColor: COLORS.alcoholDim,
    borderColor: COLORS.alcohol,
  },
  presetLabel: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  presetLabelActive: {
    color: COLORS.alcohol,
  },
  presetVol: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  fieldsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  fieldCol: {
    flex: 1,
  },
  numInput: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
    textAlign: 'center',
    minHeight: TOUCH_TARGET,
    paddingHorizontal: 8,
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  qtyChip: {
    minWidth: TOUCH_TARGET,
    minHeight: TOUCH_TARGET,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyChipActive: {
    backgroundColor: COLORS.alcoholDim,
    borderColor: COLORS.alcohol,
  },
  qtyText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  qtyTextActive: {
    color: COLORS.alcohol,
  },
  qtyStepper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 4,
    minHeight: TOUCH_TARGET,
  },
  qtyStepBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyStepVal: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  dateChip: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
  },
  dateChipText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  textInput: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    paddingHorizontal: SPACING.md,
    minHeight: TOUCH_TARGET,
  },
  saveBtn: {
    minHeight: 52,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.alcohol,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: SPACING.sm,
  },
  saveBtnText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  deleteBtn: {
    minHeight: TOUCH_TARGET,
    marginTop: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    backgroundColor: COLORS.dangerDim,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deleteText: {
    color: COLORS.danger,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
});
