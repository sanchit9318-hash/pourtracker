import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import { useApp } from '../context/AppContext';
import { triggerLightHaptic } from '../services/haptics';
import { COLORS, FONT_SIZE, RADIUS, TAB_BAR_HEIGHT, TOUCH_TARGET } from '../utils/theme';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

type RouteKey = 'index' | 'analytics' | 'drinks' | 'settings';

const TAB_META: Record<
  RouteKey,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  index: { label: 'Log', icon: 'home-outline', activeIcon: 'home' },
  analytics: { label: 'Analytics', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
  drinks: { label: 'Drinks', icon: 'wine-outline', activeIcon: 'wine' },
  settings: { label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
};

export function AMOLEDTabBar({ state, emitter, navigateToTab, insets }: TabBarProps) {
  const { openLogModal } = useApp();

  const renderTab = (routeIndex: number) => {
    const route = state.routes[routeIndex];
    if (!route) return null;
    const meta = TAB_META[route.name as RouteKey];
    if (!meta) return null;
    const isFocused = state.index === routeIndex;

    const onPress = () => {
      const event = emitter.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (!isFocused && !event.defaultPrevented) {
        triggerLightHaptic();
        navigateToTab(route.key);
      }
    };

    return (
      <Pressable
        key={route.key}
        accessibilityRole="button"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={meta.label}
        onPress={onPress}
        style={({ pressed }) => [styles.tabButton, pressed && styles.tabPressed]}
      >
        <Ionicons
          name={isFocused ? meta.activeIcon : meta.icon}
          size={21}
          color={isFocused ? COLORS.alcohol : COLORS.textSecondary}
        />
        <Text
          style={[styles.tabLabel, isFocused && styles.tabLabelActive]}
          numberOfLines={1}
        >
          {meta.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.outer, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={styles.bar}>
        {renderTab(0)}
        {renderTab(1)}

        {/* Thumb-friendly centered "+ Log Drink" action button (>48x48 dp) */}
        <View style={styles.fabSlot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log Drink"
            onPress={() => {
              triggerLightHaptic();
              openLogModal();
            }}
            style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
          >
            <Ionicons name="add" size={28} color={COLORS.textInverse} />
          </Pressable>
        </View>

        {renderTab(2)}
        {renderTab(3)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: COLORS.bg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  bar: {
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  tabButton: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    minWidth: TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
    gap: 2,
  },
  tabPressed: {
    backgroundColor: COLORS.cardElevated,
  },
  tabLabel: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  tabLabelActive: {
    color: COLORS.alcohol,
    fontWeight: '600',
  },
  fabSlot: {
    width: 66,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.alcohol,
    borderWidth: 2,
    borderColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -6,
  },
  fabPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.95 }],
  },
});
