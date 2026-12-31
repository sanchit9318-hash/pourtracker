import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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
import {
  clearAllLogs,
  clearSampleData,
  getAllLogs,
  loadSampleData,
} from '../../src/db/repository';
import { exportBackupAsJson, exportLogsAsCsv } from '../../src/services/exportService';
import {
  clearGeminiApiKey,
  GEMINI_MODEL_PRESETS,
  getGeminiApiKey,
  setGeminiApiKey,
  setGeminiModel,
} from '../../src/services/secureKeys';
import { testGeminiApiKey } from '../../src/services/visionScanner';
import {
  triggerDeleteHaptic,
  triggerLightHaptic,
  triggerSuccessHaptic,
} from '../../src/services/haptics';
import type { StandardDrinkGrams, VolumeUnit } from '../../src/utils/calculations';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TOUCH_TARGET } from '../../src/utils/theme';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const {
    settings,
    drinks,
    sampleCount,
    geminiConfigured,
    geminiModel,
    updateSetting,
    refreshGeminiConfig,
    bumpDataVersion,
  } = useApp();

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [customModelInput, setCustomModelInput] = useState(geminiModel);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setCustomModelInput(geminiModel);
  }, [geminiModel]);

  const handleSaveApiKey = async () => {
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      Alert.alert('Empty Key', 'Paste your Gemini API key before tapping Save.');
      return;
    }
    setBusyAction('key');
    setTestResult(null);
    try {
      await setGeminiApiKey(trimmed);
      await refreshGeminiConfig();
      setApiKeyInput('');
      triggerSuccessHaptic();
      Alert.alert(
        'Key Saved Securely',
        'Your gemini_api_key is stored in the Android Keystore via expo-secure-store.'
      );
    } catch (err) {
      Alert.alert('Keystore Error', err instanceof Error ? err.message : 'Failed to store key.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestKey = async () => {
    setBusyAction('testKey');
    setTestResult(null);
    try {
      const candidateKey = apiKeyInput.trim() || (await getGeminiApiKey()) || '';
      const activeModel = customModelInput.trim() || geminiModel;
      const result = await testGeminiApiKey(candidateKey, activeModel);
      setTestResult({ ok: result.ok, message: result.message });
      if (result.ok) {
        triggerSuccessHaptic();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearApiKey = () => {
    Alert.alert(
      'Remove Gemini API Key',
      'Delete gemini_api_key from Android Keystore? Scanning will return to Demo mode.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await clearGeminiApiKey();
            await refreshGeminiConfig();
            setTestResult(null);
            triggerDeleteHaptic();
          },
        },
      ]
    );
  };

  const handleSelectModelPreset = async (preset: string) => {
    triggerLightHaptic();
    setCustomModelInput(preset);
    setTestResult(null);
    await setGeminiModel(preset);
    await refreshGeminiConfig();
  };

  const handleSaveCustomModel = async () => {
    const cleaned = customModelInput.trim();
    if (!cleaned) return;
    setBusyAction('model');
    setTestResult(null);
    try {
      const saved = await setGeminiModel(cleaned);
      setCustomModelInput(saved);
      await refreshGeminiConfig();
      triggerSuccessHaptic();
      Alert.alert('Model Saved', `Scanner will use "${saved}".`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = async () => {
    setBusyAction('csv');
    try {
      const logs = await getAllLogs();
      await exportLogsAsCsv(logs, settings);
      triggerSuccessHaptic();
    } catch (err) {
      Alert.alert('Export Failed', err instanceof Error ? err.message : 'Could not export CSV.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportJson = async () => {
    setBusyAction('json');
    try {
      const logs = await getAllLogs();
      await exportBackupAsJson(logs, drinks, settings);
      triggerSuccessHaptic();
    } catch (err) {
      Alert.alert('Backup Failed', err instanceof Error ? err.message : 'Could not export JSON.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadSample = async () => {
    setBusyAction('loadSample');
    try {
      const count = await loadSampleData();
      await bumpDataVersion();
      triggerSuccessHaptic();
      Alert.alert(
        'Sample Data Loaded',
        `Added ${count} sample drink entries across Day, Week, Month, and Year.`
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearSample = async () => {
    await clearSampleData();
    await bumpDataVersion();
    triggerDeleteHaptic();
    Alert.alert('Sample Data Cleared', 'Removed sample entries while keeping your personal logs intact.');
  };

  const handleClearAll = () => {
    Alert.alert(
      'Delete All Drink Logs',
      'This permanently clears every logged entry from SQLite. Your drink catalog, barcode cache, and settings stay intact.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: async () => {
            await clearAllLogs();
            await bumpDataVersion();
            triggerDeleteHaptic();
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: Math.max(insets.top, 10) }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.subtitle}>Offline-first · True AMOLED #000000</Text>
        </View>

        {/* Units & Math */}
        <Text style={styles.sectionLabel}>UNITS & CALCULATION</Text>
        <View style={styles.card}>
          <Text style={styles.rowTitle}>Volume Unit</Text>
          <View style={styles.toggleRow}>
            {(['ml', 'oz'] as VolumeUnit[]).map((u) => {
              const active = settings.volumeUnit === u;
              return (
                <Pressable
                  key={u}
                  onPress={() => {
                    triggerLightHaptic();
                    updateSetting('volumeUnit', u);
                  }}
                  style={[styles.choiceBtn, active && styles.choiceBtnActive]}
                >
                  <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                    {u === 'ml' ? 'Metric (ml)' : 'Fluid oz'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.divider} />

          <Text style={styles.rowTitle}>Standard Drink Definition</Text>
          <Text style={styles.rowSub}>Grams of pure ethanol per standard drink</Text>
          <View style={styles.toggleRow}>
            {([14, 10, 8] as StandardDrinkGrams[]).map((g) => {
              const active = settings.standardDrinkGrams === g;
              return (
                <Pressable
                  key={g}
                  onPress={() => {
                    triggerLightHaptic();
                    updateSetting('standardDrinkGrams', g);
                  }}
                  style={[styles.choiceBtn, active && styles.choiceBtnActive]}
                >
                  <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                    {g} g{g === 14 ? ' (US)' : g === 10 ? ' (EU)' : ' (UK)'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Gemini Vision Keystore */}
        <Text style={styles.sectionLabel}>GEMINI VISION AI (ANDROID KEYSTORE)</Text>
        <View style={styles.card}>
          <View style={styles.keyStatusBox}>
            <Ionicons
              name={geminiConfigured ? 'shield-checkmark' : 'flask-outline'}
              size={16}
              color={geminiConfigured ? COLORS.success : COLORS.alcohol}
            />
            <Text style={styles.keyStatusText}>
              {geminiConfigured
                ? `Key saved securely (gemini_api_key). Active model: ${geminiModel}.`
                : 'No key saved — AI photo scanner runs in Demo mode.'}
            </Text>
          </View>

          <Text style={styles.rowTitle}>Gemini API Key</Text>
          <TextInput
            value={apiKeyInput}
            onChangeText={setApiKeyInput}
            placeholder={
              geminiConfigured ? 'Paste new key to replace stored key…' : 'Enter Gemini API key…'
            }
            placeholderTextColor={COLORS.textMuted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.keyInput}
          />

          <View style={styles.keyActions}>
            <Pressable
              disabled={busyAction === 'key'}
              onPress={handleSaveApiKey}
              style={styles.saveKeyBtn}
            >
              <Text style={styles.saveKeyText}>
                {busyAction === 'key' ? 'Saving…' : 'Save'}
              </Text>
            </Pressable>

            <Pressable
              disabled={busyAction === 'testKey'}
              onPress={handleTestKey}
              style={styles.testKeyBtn}
            >
              {busyAction === 'testKey' ? (
                <ActivityIndicator size="small" color={COLORS.liquid} />
              ) : (
                <Text style={styles.testKeyText}>Test Key</Text>
              )}
            </Pressable>

            {geminiConfigured ? (
              <Pressable onPress={handleClearApiKey} style={styles.clearKeyBtn}>
                <Text style={styles.clearKeyText}>Remove</Text>
              </Pressable>
            ) : null}
          </View>

          {testResult ? (
            <View
              style={[
                styles.testResultBox,
                testResult.ok ? styles.testResultOk : styles.testResultErr,
              ]}
            >
              <Ionicons
                name={testResult.ok ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={testResult.ok ? COLORS.success : COLORS.calories}
              />
              <Text
                style={[
                  styles.testResultText,
                  { color: testResult.ok ? COLORS.success : COLORS.calories },
                ]}
              >
                {testResult.message}
              </Text>
            </View>
          ) : null}

          <View style={styles.divider} />

          <Text style={styles.rowTitle}>Gemini Model</Text>
          <Text style={styles.rowSub}>Select a preset or enter a custom model ID</Text>
          <View style={styles.toggleRow}>
            {GEMINI_MODEL_PRESETS.map((preset) => {
              const active = geminiModel === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => handleSelectModelPreset(preset)}
                  style={[styles.choiceBtn, active && styles.choiceBtnActive]}
                >
                  <Text
                    style={[styles.choiceText, styles.modelPresetText, active && styles.choiceTextActive]}
                    numberOfLines={1}
                  >
                    {preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.customModelRow}>
            <TextInput
              value={customModelInput}
              onChangeText={setCustomModelInput}
              placeholder="gemini-3.5-flash-lite"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.keyInput, { flex: 1, marginBottom: 0 }]}
            />
            <Pressable
              disabled={busyAction === 'model'}
              onPress={handleSaveCustomModel}
              style={styles.saveModelBtn}
            >
              <Text style={styles.saveModelText}>Set</Text>
            </Pressable>
          </View>

          <Text style={styles.securityNote}>
            Keys are stored locally in expo-secure-store and sent via x-goog-api-key header only when scanning or testing.
          </Text>
        </View>

        {/* Data Export & Sample Data */}
        <Text style={styles.sectionLabel}>DATA & BACKUPS</Text>
        <View style={styles.card}>
          <Pressable
            disabled={busyAction === 'csv'}
            onPress={handleExportCsv}
            style={({ pressed }) => [styles.actionRow, pressed && styles.rowPressed]}
          >
            <Ionicons name="document-text-outline" size={20} color={COLORS.liquid} />
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>Export Logs as CSV</Text>
              <Text style={styles.actionSub}>Includes pure alcohol, std drinks & calories</Text>
            </View>
            <Ionicons name="share-outline" size={18} color={COLORS.textMuted} />
          </Pressable>

          <View style={styles.dividerTight} />

          <Pressable
            disabled={busyAction === 'json'}
            onPress={handleExportJson}
            style={({ pressed }) => [styles.actionRow, pressed && styles.rowPressed]}
          >
            <Ionicons name="code-slash-outline" size={20} color={COLORS.alcohol} />
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>Export Full JSON Backup</Text>
              <Text style={styles.actionSub}>Logs, settings, and custom/scanned drinks</Text>
            </View>
            <Ionicons name="share-outline" size={18} color={COLORS.textMuted} />
          </Pressable>

          <View style={styles.dividerTight} />

          <Pressable
            disabled={busyAction === 'loadSample'}
            onPress={handleLoadSample}
            style={({ pressed }) => [styles.actionRow, pressed && styles.rowPressed]}
          >
            <Ionicons name="sparkles-outline" size={20} color={COLORS.alcohol} />
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>Load Sample Data</Text>
              <Text style={styles.actionSub}>
                Populate Day, Week, Month & Year analytics preview
              </Text>
            </View>
            <Ionicons name="add-circle-outline" size={18} color={COLORS.textMuted} />
          </Pressable>

          {sampleCount > 0 ? (
            <>
              <View style={styles.dividerTight} />
              <Pressable
                onPress={handleClearSample}
                style={({ pressed }) => [styles.actionRow, pressed && styles.rowPressed]}
              >
                <Ionicons name="close-circle-outline" size={20} color={COLORS.calories} />
                <View style={styles.actionText}>
                  <Text style={styles.actionTitle}>Clear Sample Data ({sampleCount})</Text>
                  <Text style={styles.actionSub}>Keeps all your real logged drinks</Text>
                </View>
              </Pressable>
            </>
          ) : null}

          <View style={styles.dividerTight} />

          <Pressable
            onPress={handleClearAll}
            style={({ pressed }) => [styles.actionRow, pressed && styles.rowPressed]}
          >
            <Ionicons name="trash-outline" size={20} color={COLORS.danger} />
            <View style={styles.actionText}>
              <Text style={[styles.actionTitle, { color: COLORS.danger }]}>Clear All Logs</Text>
              <Text style={styles.actionSub}>Deletes every logged drink from SQLite</Text>
            </View>
          </Pressable>
        </View>

        {/* About & Attribution */}
        <Text style={styles.sectionLabel}>ABOUT & MATH</Text>
        <View style={styles.card}>
          <Text style={styles.formulaText}>
            Pure Alcohol (ml) = Volume (ml) × (ABV% / 100){'\n'}
            Ethanol Mass (g) = Pure Alcohol (ml) × 0.789{'\n'}
            Alcohol kcal = Ethanol Mass (g) × 7{'\n'}
            Total kcal = Alcohol kcal + Mixer/Carb kcal
          </Text>
          <View style={styles.dividerTight} />
          <Text style={styles.aboutText}>
            PourTracker v1.0.0 · Galaxy S23 AMOLED (360×780 dp baseline) · Offline SQLite · No login or cloud server required.
          </Text>
          <Text style={[styles.aboutText, { marginTop: 6, color: COLORS.textSecondary }]}>
            Packaged product barcode data provided by Open Food Facts (ODbL 1.0).
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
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
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  rowTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  rowSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  choiceBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET - 4,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  choiceBtnActive: {
    backgroundColor: COLORS.alcoholDim,
    borderColor: COLORS.alcohol,
  },
  choiceText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  modelPresetText: {
    fontSize: 11,
  },
  choiceTextActive: {
    color: COLORS.alcohol,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderSubtle,
    marginVertical: SPACING.md,
  },
  dividerTight: {
    height: 1,
    backgroundColor: COLORS.borderSubtle,
    marginVertical: SPACING.xs,
  },
  keyStatusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    marginBottom: SPACING.md,
  },
  keyStatusText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
  },
  keyInput: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    paddingHorizontal: SPACING.md,
    minHeight: TOUCH_TARGET,
    marginTop: 6,
    marginBottom: SPACING.sm,
  },
  keyActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  saveKeyBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET - 2,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.alcohol,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveKeyText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  testKeyBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET - 2,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.liquidDim,
    borderWidth: 1,
    borderColor: COLORS.liquidBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testKeyText: {
    color: COLORS.liquid,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  clearKeyBtn: {
    minHeight: TOUCH_TARGET - 2,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.dangerDim,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearKeyText: {
    color: COLORS.danger,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  testResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  testResultOk: {
    backgroundColor: COLORS.successDim,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  testResultErr: {
    backgroundColor: COLORS.dangerDim,
    borderColor: COLORS.dangerBorder,
  },
  testResultText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 16,
  },
  customModelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  saveModelBtn: {
    minHeight: TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  saveModelText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  securityNote: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: SPACING.sm,
    lineHeight: 15,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 54,
    paddingHorizontal: 4,
    borderRadius: RADIUS.sm,
  },
  rowPressed: {
    backgroundColor: COLORS.cardElevated,
  },
  actionText: {
    flex: 1,
    minWidth: 0,
  },
  actionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  actionSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  formulaText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    lineHeight: 20,
    fontFamily: Platform.OS === 'android' ? 'monospace' : 'Courier',
    marginBottom: SPACING.sm,
  },
  aboutText: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: SPACING.xs,
  },
});
