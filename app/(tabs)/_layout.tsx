import React from 'react';
import { Tabs } from 'expo-router';
import { AMOLEDTabBar } from '../../src/components/AMOLEDTabBar';
import { COLORS } from '../../src/utils/theme';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <AMOLEDTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: COLORS.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Log' }} />
      <Tabs.Screen name="analytics" options={{ title: 'Analytics' }} />
      <Tabs.Screen name="drinks" options={{ title: 'Drinks' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
