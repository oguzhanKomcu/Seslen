import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { TriangleAlert, Vibrate } from 'lucide-react-native';
import { Body, Card, IconBadge, Screen, Section } from '../components/ui';
import { useSeslen } from '../state/SeslenContext';
import { Category, Seslen } from '../native/Seslen';
import { visualFor } from '../icons';
import { colors, radius, soft, space, type } from '../theme';

const HINTS: Record<string, string> = {
  door: 'İki uzun titreşim',
  horn: 'Hızlı, kesik titreşim',
  siren: 'Acil durum deseni',
  alarm: 'Duman ve yangın alarmları',
  baby: 'Üç orta titreşim',
  dog: 'İki kısa titreşim',
  phone: 'Üç orta-uzun titreşim',
  glass: 'Çok hızlı titreşim',
  name: 'Tek uzun, yumuşak titreşim',
  custom: 'Kendi kaydettiğiniz sesler',
};

export function SoundsScreen() {
  const { config, categories, updateConfig } = useSeslen();
  if (!config) {
    return null;
  }
  const danger = categories.filter(c => c.danger);
  const other = categories.filter(c => !c.danger);

  const card = (c: Category) => (
    <SoundCard
      key={c.id}
      category={c}
      enabled={config.enabled[c.id] ?? true}
      onToggle={v => updateConfig({ enabled: { ...config.enabled, [c.id]: v } })}
    />
  );

  return (
    <Screen>
      <Body dim>
        Her ses türünün kendine özgü bir titreşim deseni var; telefonu cebinizden çıkarmadan neyin olduğunu
        anlayabilirsiniz. Deseni hissetmek için "Dene"ye dokunun.
      </Body>
      <Section title="Tehlike sesleri" />
      {danger.map(card)}
      <Section title="Günlük sesler" />
      {other.map(card)}
    </Screen>
  );
}

function SoundCard({
  category: c,
  enabled,
  onToggle,
}: {
  category: Category;
  enabled: boolean;
  onToggle: (v: boolean) => void;
}) {
  const v = visualFor(c.id);
  return (
    <Card style={!enabled && s.disabled}>
      <View style={s.head}>
        <View>
          <IconBadge icon={v.icon} color={v.color} size={48} />
          {c.danger ? (
            <View style={s.dangerDot} accessibilityLabel="Tehlike sesi">
              <TriangleAlert size={12} color={colors.onColor} strokeWidth={2.6} />
            </View>
          ) : null}
        </View>
        <View style={s.flex1}>
          <Text style={s.title}>{c.title}</Text>
          <Text style={s.hint}>{HINTS[c.id]}</Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={onToggle}
          accessibilityLabel={`${c.title} uyarısı`}
          trackColor={{ true: colors.primary, false: colors.surfaceRaised }}
          thumbColor={colors.onColor}
        />
      </View>
      <View style={s.foot}>
        <Pattern timings={c.vibration ?? []} color={v.color} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${c.title} uyarısını dene`}
          onPress={() => Seslen.testAlert(c.id)}
          style={({ pressed }) => [s.try, { backgroundColor: soft(v.color, pressed ? 0.3 : 0.16) }]}>
          <Vibrate size={16} color={v.color} strokeWidth={2.4} />
          <Text style={[s.tryText, { color: v.color }]}>Dene</Text>
        </Pressable>
      </View>
    </Card>
  );
}

/** Titreşim desenini zaman çizelgesi olarak gösterir: dolu kısımlar titreşim, boşluklar bekleme. */
function Pattern({ timings, color }: { timings: number[]; color: string }) {
  const total = timings.reduce((a, b) => a + b, 0) || 1;
  return (
    <View style={s.pattern} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {timings.map((ms, i) =>
        ms === 0 ? null : (
          <View
            key={i}
            style={[
              s.segment,
              { flex: ms / total },
              i % 2 === 1 ? { backgroundColor: color } : s.gap,
            ]}
          />
        ),
      )}
    </View>
  );
}

const s = StyleSheet.create({
  flex1: { flex: 1 },
  disabled: { opacity: 0.55 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dangerDot: {
    position: 'absolute',
    right: -6,
    top: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...type.headline, color: colors.text },
  hint: { ...type.caption, color: colors.textDim, marginTop: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  pattern: {
    flex: 1,
    height: 10,
    flexDirection: 'row',
    borderRadius: 5,
    overflow: 'hidden',
    gap: 2,
  },
  segment: { height: '100%', borderRadius: 3 },
  gap: { backgroundColor: 'transparent' },
  try: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tryText: { ...type.caption, fontWeight: '800', fontSize: 14 },
});
