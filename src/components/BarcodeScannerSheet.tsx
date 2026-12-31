import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  lookupBarcode,
  normalizeBarcode,
  type BarcodeLookupResult,
  type ParsedBarcodeDrink,
} from '../services/barcodeLookup';
import { triggerLightHaptic, triggerSuccessHaptic } from '../services/haptics';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TABULAR_NUMS, TOUCH_TARGET } from '../utils/theme';

interface BarcodeScannerSheetProps {
  isActive: boolean;
  onClose: () => void;
  onFound: (drink: ParsedBarcodeDrink) => void;
  onSwitchToAiScan: (barcode?: string) => void;
  onManualEntry: (prefill: {
    barcode: string;
    drinkName?: string;
    estimatedVolumeMl?: number;
  }) => void;
}

export function BarcodeScannerSheet({
  isActive,
  onClose,
  onFound,
  onSwitchToAiScan,
  onManualEntry,
}: BarcodeScannerSheetProps) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();

  const [torchOn, setTorchOn] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [paused, setPaused] = useState(false);
  const [manualInputVisible, setManualInputVisible] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [failureState, setFailureState] = useState<{
    barcode: string;
    reason: 'not_found' | 'network_error' | 'rate_limited' | 'missing_abv';
    message: string;
    partialDrink?: ParsedBarcodeDrink;
  } | null>(null);

  // Dual lock: ref prevents same-frame rapid-fire calls before React re-renders
  const isProcessingRef = useRef(false);

  useEffect(() => {
    if (!isActive) {
      setTorchOn(false);
      isProcessingRef.current = false;
    }
  }, [isActive]);

  const resetScanner = () => {
    setFailureState(null);
    setLookingUp(false);
    setPaused(false);
    isProcessingRef.current = false;
  };

  const processBarcode = async (rawCode: string) => {
    const clean = normalizeBarcode(rawCode);
    if (!clean) return;

    isProcessingRef.current = true;
    setPaused(true);
    setLookingUp(true);
    setFailureState(null);
    setManualInputVisible(false);
    triggerLightHaptic();

    try {
      const result: BarcodeLookupResult = await lookupBarcode(clean);
      if (result.found) {
        triggerSuccessHaptic();
        if (result.drink.missingAbvWarning) {
          setFailureState({
            barcode: result.drink.barcode,
            reason: 'missing_abv',
            message:
              'ABV% missing in Open Food Facts — verify or scan the label with AI.',
            partialDrink: result.drink,
          });
          setLookingUp(false);
          return;
        }
        onFound(result.drink);
        return;
      }

      setFailureState({
        barcode: result.barcode,
        reason: result.reason,
        message: result.message,
      });
    } finally {
      setLookingUp(false);
    }
  };

  const handleBarcodeScanned = (event: BarcodeScanningResult) => {
    if (isProcessingRef.current || paused || lookingUp || !event.data) return;
    processBarcode(event.data);
  };

  const handleManualSubmit = () => {
    const clean = normalizeBarcode(manualCode);
    if (!clean) return;
    setManualCode('');
    processBarcode(clean);
  };

  // Permission State 1: Loading (pure black, zero white flash)
  if (!permission) {
    return <View style={styles.blackFill} />;
  }

  // Permission State 2: Not granted yet (can ask again)
  if (!permission.granted && permission.canAskAgain) {
    return (
      <View
        style={[
          styles.permissionContainer,
          { paddingTop: Math.max(insets.top + 16, 32), paddingBottom: Math.max(insets.bottom + 16, 24) },
        ]}
      >
        <View style={styles.permTopBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close barcode scanner"
            onPress={onClose}
            style={styles.iconBtn}
          >
            <Ionicons name="close" size={24} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.permCard}>
          <View style={styles.permIconCircle}>
            <Ionicons name="barcode-outline" size={34} color={COLORS.liquid} />
          </View>
          <Text style={styles.permTitle}>Camera Access Needed</Text>
          <Text style={styles.permText}>
            Camera access is only used to scan drink barcodes locally and match them against Open Food Facts. No video is recorded or uploaded.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              triggerLightHaptic();
              requestPermission();
            }}
            style={styles.permPrimaryBtn}
          >
            <Ionicons name="camera" size={18} color={COLORS.textInverse} />
            <Text style={styles.permPrimaryText}>Grant Camera Permission</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onSwitchToAiScan()}
            style={styles.permSecondaryBtn}
          >
            <Text style={styles.permSecondaryText}>Label missing? Switch to AI Photo Scan</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // Permission State 3: Permanently denied
  if (!permission.granted && !permission.canAskAgain) {
    return (
      <View
        style={[
          styles.permissionContainer,
          { paddingTop: Math.max(insets.top + 16, 32), paddingBottom: Math.max(insets.bottom + 16, 24) },
        ]}
      >
        <View style={styles.permTopBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close barcode scanner"
            onPress={onClose}
            style={styles.iconBtn}
          >
            <Ionicons name="close" size={24} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.permCard}>
          <View style={[styles.permIconCircle, { borderColor: COLORS.alcoholBorder, backgroundColor: COLORS.alcoholDim }]}>
            <Ionicons name="settings-outline" size={32} color={COLORS.alcohol} />
          </View>
          <Text style={styles.permTitle}>Camera Permission Disabled</Text>
          <Text style={styles.permText}>
            Enable Camera permission in Android Settings to scan barcodes on cans and bottles.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openSettings()}
            style={styles.permPrimaryBtn}
          >
            <Text style={styles.permPrimaryText}>Open Android Settings</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setManualInputVisible(true)}
            style={styles.permSecondaryBtn}
          >
            <Text style={styles.permSecondaryText}>Enter barcode manually</Text>
          </Pressable>

          {manualInputVisible ? (
            <View style={styles.inlineManualBox}>
              <TextInput
                value={manualCode}
                onChangeText={setManualCode}
                placeholder="e.g., 5000159461122"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="number-pad"
                style={[styles.manualInput, TABULAR_NUMS]}
                onSubmitEditing={handleManualSubmit}
              />
              <Pressable onPress={handleManualSubmit} style={styles.manualGoBtn}>
                <Text style={styles.manualGoText}>Lookup</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  const isScanningPaused = paused || lookingUp || Boolean(failureState) || manualInputVisible;

  return (
    <View style={styles.blackFill}>
      {/* CameraView MUST have zero children — all overlays are rendered as siblings */}
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        active={isActive && !failureState}
        enableTorch={torchOn}
        barcodeScannerSettings={{
          barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'],
        }}
        onBarcodeScanned={isScanningPaused ? undefined : handleBarcodeScanned}
      />

      {/* Sibling Overlay Container */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlayRoot}
        pointerEvents="box-none"
      >
        {/* Top AMOLED safe-area bar */}
        <View style={[styles.topBar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close barcode scanner"
            onPress={onClose}
            style={styles.iconBtn}
          >
            <Ionicons name="close" size={24} color={COLORS.textPrimary} />
          </Pressable>

          <View style={styles.topCenter}>
            <Text style={styles.topTitle}>Scan Barcode</Text>
            <Text style={styles.topSub}>Free · Open Food Facts + Offline Cache</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
            onPress={() => {
              triggerLightHaptic();
              setTorchOn((t) => !t);
            }}
            style={[styles.iconBtn, torchOn && styles.torchActiveBtn]}
          >
            <Ionicons
              name={torchOn ? 'flash' : 'flash-outline'}
              size={22}
              color={torchOn ? COLORS.alcohol : COLORS.textPrimary}
            />
          </Pressable>
        </View>

        {/* Center Reticle OR Fallback Action Card */}
        <View style={styles.centerZone} pointerEvents="box-none">
          {lookingUp ? (
            <View style={styles.statusCard}>
              <ActivityIndicator size="large" color={COLORS.liquid} />
              <Text style={styles.statusTitle}>Looking up barcode…</Text>
              <Text style={styles.statusSub}>Checking local cache & Open Food Facts</Text>
            </View>
          ) : failureState ? (
            <View style={styles.fallbackCard}>
              <View style={styles.fallbackIconRow}>
                <Ionicons
                  name={
                    failureState.reason === 'missing_abv'
                      ? 'warning-outline'
                      : failureState.reason === 'network_error'
                        ? 'cloud-offline-outline'
                        : 'search-outline'
                  }
                  size={22}
                  color={COLORS.alcohol}
                />
                <Text style={styles.fallbackTitle}>
                  {failureState.reason === 'missing_abv'
                    ? 'Missing ABV%'
                    : failureState.reason === 'rate_limited'
                      ? 'Rate Limit Reached'
                      : failureState.reason === 'network_error'
                        ? 'Lookup Offline'
                        : 'Barcode Not Found'}
                </Text>
              </View>

              <Text style={[styles.barcodeChipText, TABULAR_NUMS]}>
                Code: {failureState.barcode}
              </Text>
              <Text style={styles.fallbackMsg}>{failureState.message}</Text>

              {failureState.partialDrink ? (
                <Text style={styles.partialName}>
                  Matched: {failureState.partialDrink.drinkName} (
                  {failureState.partialDrink.estimatedVolumeMl} ml)
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => onSwitchToAiScan(failureState.barcode)}
                style={styles.fbPrimaryBtn}
              >
                <Ionicons name="sparkles" size={18} color={COLORS.textInverse} />
                <Text style={styles.fbPrimaryText}>Scan Label with Gemini AI</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (failureState.partialDrink) {
                    onFound(failureState.partialDrink);
                  } else {
                    onManualEntry({ barcode: failureState.barcode });
                  }
                }}
                style={styles.fbSecondaryBtn}
              >
                <Ionicons name="create-outline" size={18} color={COLORS.textPrimary} />
                <Text style={styles.fbSecondaryText}>Enter Manually</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={resetScanner}
                style={styles.fbGhostBtn}
              >
                <Ionicons name="refresh" size={16} color={COLORS.liquid} />
                <Text style={styles.fbGhostText}>Scan Again</Text>
              </Pressable>
            </View>
          ) : manualInputVisible ? (
            <View style={styles.fallbackCard}>
              <Text style={styles.fallbackTitle}>Enter Barcode Manually</Text>
              <Text style={styles.fallbackMsg}>
                Useful when a bottle label is glossy, torn, or curved.
              </Text>
              <TextInput
                value={manualCode}
                onChangeText={setManualCode}
                placeholder="EAN / UPC digits (e.g., 5000159461122)"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="number-pad"
                autoFocus
                style={[styles.manualInputFull, TABULAR_NUMS]}
                onSubmitEditing={handleManualSubmit}
              />
              <View style={styles.manualBtnRow}>
                <Pressable
                  onPress={() => setManualInputVisible(false)}
                  style={[styles.fbSecondaryBtn, { flex: 1, marginTop: 0 }]}
                >
                  <Text style={styles.fbSecondaryText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={handleManualSubmit}
                  style={[styles.fbPrimaryBtn, { flex: 1, marginTop: 0 }]}
                >
                  <Text style={styles.fbPrimaryText}>Look Up</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.reticleWrap} pointerEvents="none">
              <View style={styles.reticle}>
                {/* Crisp #F59E0B corner accents */}
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
                <View style={styles.scanLine} />
              </View>
              <Text style={styles.reticleHint}>
                Align EAN / UPC barcode inside the frame
              </Text>
            </View>
          )}
        </View>

        {/* Bottom AMOLED safe-area bar */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              triggerLightHaptic();
              setManualInputVisible(true);
            }}
            style={styles.manualToggleBtn}
          >
            <Ionicons name="keypad-outline" size={16} color={COLORS.liquid} />
            <Text style={styles.manualToggleText}>Enter barcode manually</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              triggerLightHaptic();
              onSwitchToAiScan();
            }}
            style={styles.switchAiBtn}
          >
            <Ionicons name="camera-outline" size={16} color={COLORS.alcohol} />
            <Text style={styles.switchAiText}>
              Label missing? Switch to AI Photo Scan
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const CORNER = 26;
const CORNER_W = 3;

const styles = StyleSheet.create({
  blackFill: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  overlayRoot: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
    backgroundColor: 'rgba(0, 0, 0, 0.86)',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  topCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  topTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  topSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  iconBtn: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchActiveBtn: {
    backgroundColor: COLORS.alcoholDim,
    borderColor: COLORS.alcohol,
  },
  centerZone: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  reticleWrap: {
    alignItems: 'center',
  },
  reticle: {
    width: 268,
    height: 158,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.08)',
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: COLORS.alcohol,
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: CORNER_W, borderLeftWidth: CORNER_W, borderTopLeftRadius: 8 },
  cornerTR: { top: 0, right: 0, borderTopWidth: CORNER_W, borderRightWidth: CORNER_W, borderTopRightRadius: 8 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: CORNER_W, borderLeftWidth: CORNER_W, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: CORNER_W, borderRightWidth: CORNER_W, borderBottomRightRadius: 8 },
  scanLine: {
    width: '86%',
    height: 1.5,
    backgroundColor: 'rgba(245, 158, 11, 0.72)',
  },
  reticleHint: {
    marginTop: SPACING.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statusCard: {
    width: '100%',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 8,
  },
  statusTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    marginTop: 4,
  },
  statusSub: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
  },
  fallbackCard: {
    width: '100%',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },
  fallbackIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  fallbackTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  barcodeChipText: {
    color: COLORS.liquid,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    marginBottom: 6,
  },
  fallbackMsg: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    lineHeight: 19,
    marginBottom: SPACING.sm,
  },
  partialName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    marginBottom: SPACING.sm,
  },
  fbPrimaryBtn: {
    minHeight: TOUCH_TARGET,
    marginTop: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.alcohol,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fbPrimaryText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  fbSecondaryBtn: {
    minHeight: TOUCH_TARGET,
    marginTop: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fbSecondaryText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  fbGhostBtn: {
    minHeight: TOUCH_TARGET,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  fbGhostText: {
    color: COLORS.liquid,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  manualInputFull: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    paddingHorizontal: SPACING.md,
    minHeight: TOUCH_TARGET,
    marginTop: SPACING.sm,
    marginBottom: SPACING.md,
  },
  manualBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  bottomBar: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: SPACING.sm,
    backgroundColor: 'rgba(0, 0, 0, 0.88)',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  manualToggleBtn: {
    minHeight: TOUCH_TARGET,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  manualToggleText: {
    color: COLORS.liquid,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  switchAiBtn: {
    minHeight: TOUCH_TARGET,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.alcoholBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  switchAiText: {
    color: COLORS.alcohol,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: SPACING.lg,
  },
  permTopBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: SPACING.xl,
  },
  permCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
  },
  permIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.liquidDim,
    borderWidth: 1,
    borderColor: COLORS.liquidBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  permTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  permText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  permPrimaryBtn: {
    width: '100%',
    minHeight: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.alcohol,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  permPrimaryText: {
    color: COLORS.textInverse,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  permSecondaryBtn: {
    width: '100%',
    minHeight: TOUCH_TARGET,
    marginTop: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permSecondaryText: {
    color: COLORS.liquid,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  inlineManualBox: {
    width: '100%',
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  manualInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    paddingHorizontal: SPACING.md,
    minHeight: TOUCH_TARGET,
  },
  manualGoBtn: {
    minHeight: TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.liquid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualGoText: {
    color: COLORS.textInverse,
    fontWeight: '700',
  },
});
