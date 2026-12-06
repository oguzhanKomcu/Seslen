import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AudioLines, Info, Mic, Sparkles, Trash2 } from 'lucide-react-native';
import { Banner, Card, IconBadge, IconButton, Screen, Section } from '../components/ui';
import { CustomSound, requestPermissions, Seslen } from '../native/Seslen';
import { colors, radius, space, type } from '../theme';
import { visualFor } from '../icons';

const SECONDS = 4;
const CUSTOM = visualFor('custom');

export function CustomScreen() {
  const [sounds, setSounds] = useState<CustomSound[]>([]);
  const [name, setName] = useState('');
  const [recording, setRecording] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const refresh = useCallback(() => Seslen.getCustomSounds().then(setSounds), []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const record = async () => {
    if (!(await requestPermissions())) {
      return;
    }
    setRecording(true);
    setCountdown(SECONDS);
    const timer = setInterval(() => setCountdown(c => Math.max(0, c - 1)), 1000);
    try {
      const s = await Seslen.recordCustomSound(name || `Özel ses ${sounds.length + 1}`, SECONDS);
      setName('');
      await refresh();
      Alert.alert('Kaydedildi', `"${s.name}" artık tanınacak. Gerçek sesle deneyip emin olun.`);
    } catch (e: any) {
      Alert.alert('Kaydedilemedi', e?.message ?? String(e));
    } finally {
      clearInterval(timer);
      setRecording(false);
    }
  };

  return (
    <Screen>
      <Card style={s.hero}>
        <IconBadge icon={Sparkles} color={CUSTOM.color} size={56} />
        <Text style={s.heroTitle}>Evinize özel sesler</Text>
        <Text style={s.heroText}>
          Kendi kapı zilinizi, çamaşır makinenizin bitiş sesini ya da mikrodalganın "bip"ini tanıtın.
        </Text>

        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Sesin adı (ör. Kapı zilim)"
          placeholderTextColor={colors.textFaint}
          style={s.input}
          editable={!recording}
          accessibilityLabel="Sesin adı"
        />

        <RecordButton recording={recording} countdown={countdown} onPress={record} />

        <View style={s.tipRow}>
          <Info size={14} color={colors.textFaint} />
          <Text style={s.tip}>
            Sesi {SECONDS} saniye çaldırın, telefonu kaynağa yakın tutun. Dinleme bu sırada kısa süre duraklar.
          </Text>
        </View>
      </Card>

      <Section title="Kayıtlı sesler" right={sounds.length ? <Text style={s.count}>{sounds.length}</Text> : null} />
      {sounds.length === 0 ? (
        <Card style={s.empty}>
          <AudioLines size={32} color={colors.textFaint} />
          <Text style={s.emptyText}>Henüz özel ses yok</Text>
        </Card>
      ) : (
        <Card padded={false}>
          {sounds.map((x, i) => (
            <View key={x.id} style={[s.row, i > 0 && s.rowBorder]}>
              <IconBadge icon={AudioLines} color={CUSTOM.color} size={40} />
              <Text style={s.rowTitle} numberOfLines={1}>
                {x.name}
              </Text>
              <IconButton
                icon={Trash2}
                label={`${x.name} sil`}
                color={colors.textFaint}
                onPress={() =>
                  Alert.alert('Silinsin mi?', x.name, [
                    { text: 'Vazgeç', style: 'cancel' },
                    { text: 'Sil', style: 'destructive', onPress: () => Seslen.deleteCustomSound(x.id).then(refresh) },
                  ])
                }
              />
            </View>
          ))}
        </Card>
      )}

      <Banner
        icon={Info}
        color={colors.primary}
        title="İpucu"
        text="Aynı sesi farklı mesafelerden birkaç kez kaydetmek tanımayı güçlendirir."
      />
    </Screen>
  );
}

function RecordButton({
  recording,
  countdown,
  onPress,
}: {
  recording: boolean;
  countdown: number;
  onPress: () => void;
}) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!recording) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1000, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [recording, pulse]);

  const color = recording ? colors.danger : CUSTOM.color;
  return (
    <View style={s.recordWrap}>
      {recording ? (
        <Animated.View
          style={[
            s.ring,
            {
              borderColor: color,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
            },
          ]}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recording ? `Kaydediliyor, ${countdown} saniye` : 'Kaydı başlat'}
        disabled={recording}
        onPress={onPress}
        style={({ pressed }) => [s.record, { backgroundColor: color }, pressed && { opacity: 0.85 }]}>
        {recording ? <Text style={s.countdown}>{countdown}</Text> : <Mic size={34} color="#1A1200" strokeWidth={2.4} />}
      </Pressable>
      <Text style={[s.recordLabel, { color }]}>{recording ? 'Kaydediliyor…' : 'Kaydı başlat'}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  heroTitle: { ...type.title, color: colors.text, marginTop: space.xs },
  heroText: { ...type.body, color: colors.textDim, textAlign: 'center', fontSize: 15 },
  input: {
    alignSelf: 'stretch',
    backgroundColor: colors.surfaceAlt,
    color: colors.text,
    fontSize: 16,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: 12,
    marginTop: space.md,
  },
  recordWrap: { alignItems: 'center', marginTop: space.lg, gap: space.sm },
  ring: { position: 'absolute', top: 0, width: 84, height: 84, borderRadius: 42, borderWidth: 3 },
  record: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  countdown: { fontSize: 34, fontWeight: '900', color: colors.onColor },
  recordLabel: { ...type.headline, fontWeight: '700' },
  tipRow: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: space.sm, paddingHorizontal: space.sm },
  tip: { ...type.caption, color: colors.textFaint, flex: 1 },
  count: { ...type.caption, color: colors.textFaint, fontWeight: '700' },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  emptyText: { ...type.body, color: colors.textFaint },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowTitle: { ...type.headline, color: colors.text, flex: 1 },
});
