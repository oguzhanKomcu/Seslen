/**
 * Seslen — işitme engelliler için çevresel sesleri görsel ve dokunsal uyarılara dönüştürür.
 *
 * @format
 */

import React, { useState } from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AudioLines, BatteryLow, BellRing, House, LucideIcon, Settings2, Sparkles, Speech } from 'lucide-react-native';
import { SeslenProvider, useSeslen } from './src/state/SeslenContext';
import { HomeScreen } from './src/screens/HomeScreen';
import { SoundsScreen } from './src/screens/SoundsScreen';
import { NameScreen } from './src/screens/NameScreen';
import { CustomScreen } from './src/screens/CustomScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { colors, radius, soft, space, type } from './src/theme';

interface Tab {
  key: string;
  label: string;
  title: string;
  icon: LucideIcon;
  Screen: React.ComponentType;
}

const TABS: Tab[] = [
  { key: 'home', label: 'Ana Sayfa', title: 'Seslen', icon: House, Screen: HomeScreen },
  { key: 'sounds', label: 'Sesler', title: 'Sesler', icon: BellRing, Screen: SoundsScreen },
  { key: 'name', label: 'İsmim', title: 'İsmim', icon: Speech, Screen: NameScreen },
  { key: 'custom', label: 'Özel', title: 'Özel sesler', icon: Sparkles, Screen: CustomScreen },
  { key: 'settings', label: 'Ayarlar', title: 'Ayarlar', icon: Settings2, Screen: SettingsScreen },
];

function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <SeslenProvider>
        <AppContent />
      </SeslenProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('home');
  const { running, saver, supported } = useSeslen();
  const active = TABS.find(t => t.key === tab) ?? TABS[0];
  const visibleTabs = supported ? TABS : TABS.slice(0, 1);
  const statusColor = !running ? colors.textFaint : saver ? colors.warning : colors.accent;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          {active.key === 'home' ? (
            <View style={styles.logo}>
              <AudioLines size={20} color="#04201C" strokeWidth={2.6} />
            </View>
          ) : null}
          <Text style={styles.brand} accessibilityRole="header">
            {active.title}
          </Text>
        </View>
        {supported ? (
          <View style={[styles.status, { backgroundColor: soft(statusColor, 0.14) }]}>
            {running && saver ? (
              <BatteryLow size={14} color={statusColor} strokeWidth={2.4} />
            ) : (
              <View style={[styles.dot, { backgroundColor: statusColor }]} />
            )}
            <Text style={[styles.statusText, { color: statusColor }]}>
              {!running ? 'Kapalı' : saver ? 'Tasarruf' : 'Dinliyor'}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.flex1}>
        <active.Screen />
      </View>

      <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, space.sm) }]} accessibilityRole="tablist">
        {visibleTabs.map(t => {
          const selected = t.key === tab;
          const Icon = t.icon;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t.label}
              onPress={() => setTab(t.key)}
              style={styles.tab}>
              <View style={[styles.tabPill, selected && styles.tabPillSelected]}>
                <Icon size={22} color={selected ? colors.primary : colors.textFaint} strokeWidth={selected ? 2.4 : 2} />
              </View>
              <Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex1: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg + space.xs,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 2 },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { ...type.display, fontSize: 26, color: colors.text },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { ...type.caption, fontWeight: '700' },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingTop: space.sm,
  },
  tab: { flex: 1, alignItems: 'center', gap: 4 },
  // Arka plan her iki durumda da tanımlı: yalnızca seçilince eklenirse köşe yuvarlaması kayboluyordu.
  tabPill: {
    width: 60,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  tabPillSelected: { backgroundColor: soft(colors.primary, 0.18) },
  tabLabel: { ...type.caption, fontSize: 12, color: colors.textFaint, fontWeight: '600' },
  tabLabelSelected: { color: colors.text, fontWeight: '700' },
});

export default App;
