import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { BatteryLow, Clapperboard, Ear, Layers, MicOff, Smartphone, Trash2, X } from 'lucide-react-native';
import { Banner, Body, Button, Card, Chip, IconBadge, IconButton, Screen, Section } from '../components/ui';
import { useSeslen } from '../state/SeslenContext';
import { useOverlayPermission } from '../state/useOverlayPermission';
import { Detection, Level, Seslen } from '../native/Seslen';
import { visualFor } from '../icons';
import { colors, radius, soft, space, type } from '../theme';

const LABEL_TR: Record<string, string> = {
  speech: 'Konuşma',
  silence: 'Sessizlik',
  music: 'Müzik',
  'inside, small room': 'İç mekân',
  'vehicle horn, car horn, honking': 'Korna',
  doorbell: 'Kapı zili',
  'ding-dong': 'Kapı zili',
  knock: 'Kapı vurma',
  siren: 'Siren',
  dog: 'Köpek',
  bark: 'Havlama',
  'baby cry, infant cry': 'Bebek ağlaması',
  'smoke detector, smoke alarm': 'Duman alarmı',
  alarm: 'Alarm',
  'telephone bell ringing': 'Telefon zili',
  telephone: 'Telefon',
  ringtone: 'Zil sesi',
  vehicle: 'Araç',
  car: 'Araba',
  'traffic noise, roadway noise': 'Trafik',
  wind: 'Rüzgâr',
  'white noise': 'Uğultu',
  typing: 'Klavye',
  television: 'Televizyon',
  glass: 'Cam',
  shatter: 'Kırılma',
  growling: 'Hırlama',
  animal: 'Hayvan',
  'domestic animals, pets': 'Evcil hayvan',
  conversation: 'Sohbet',
  'narration, monologue': 'Anlatım',
  // Uyarı kategorilerinin tüm etiketleri (geçmiş listesinde İngilizce görünmesin)
  'air horn, truck horn': 'Kamyon kornası',
  toot: 'Korna',
  'car alarm': 'Araç alarmı',
  'police car (siren)': 'Polis sireni',
  'ambulance (siren)': 'Ambulans sireni',
  'fire engine, fire truck (siren)': 'İtfaiye sireni',
  'civil defense siren': 'Sivil savunma sireni',
  'emergency vehicle': 'Acil durum aracı',
  'fire alarm': 'Yangın alarmı',
  'alarm clock': 'Çalar saat',
  buzzer: 'Zil',
  'crying, sobbing': 'Ağlama',
  yip: 'Havlama',
  'bow-wow': 'Havlama',
  breaking: 'Kırılma',
};

export const trLabel = (l: string) => LABEL_TR[l.toLowerCase()] ?? l;

/** Geçmiş listesi için: Türkçesi yoksa modelin İngilizce etiketini göstermek yerine hiç gösterme. */
function historyDetail(h: Detection): string | null {
  if (h.category === 'name') {
    return `“${h.label}”`;
  }
  if (h.category === 'custom') {
    return 'Özel ses';
  }
  const tr = LABEL_TR[h.label.toLowerCase()];
  // Başlıkla aynı anlamı taşıyorsa (ör. "Bebek Ağlıyor · Ağlama") tekrar etmeye gerek yok
  return tr && !h.title.toLocaleLowerCase('tr').includes(tr.toLocaleLowerCase('tr')) ? tr : null;
}

function timeOf(ts: number) {
  const d = new Date(ts);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

function ago(ts: number) {
  const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (sec < 60) {
    return 'az önce';
  }
  const m = Math.round(sec / 60);
  if (m < 60) {
    return `${m} dk önce`;
  }
  const h = Math.round(m / 60);
  if (h < 24) {
    return `${h} sa önce`;
  }
  const d = new Date(ts);
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

const titleOf = (d: Detection) => (d.category === 'custom' ? d.label : d.title);

export function HomeScreen() {
  const { supported, running, saver, level, history, lastDetection, toggleListening, clearHistory, dismissLast } =
    useSeslen();

  if (!supported) {
    return (
      <Screen>
        <Banner
          icon={Smartphone}
          color={colors.warning}
          title="Bu platform henüz desteklenmiyor"
          text="Seslen'in arka planda dinleme ve ses tanıma motoru şu an yalnızca Android'de çalışıyor. iOS desteği yol haritasında."
        />
      </Screen>
    );
  }

  return (
    <Screen>
      {lastDetection ? <LastAlert d={lastDetection} onClose={dismissLast} /> : null}

      <ListenHero running={running} onPress={toggleListening} />

      <OverlayPrompt />

      {running && saver ? (
        <Banner
          icon={BatteryLow}
          color={colors.warning}
          title="Pil tasarrufu açık"
          text="Pil az olduğu için yalnızca korna, siren, alarm ve cam kırılması dinleniyor. Şarja takınca her şey geri açılır."
        />
      ) : null}

      {running ? <LiveCard level={level} /> : null}

      <Section
        title="Son algılananlar"
        right={history.length ? <IconButton icon={Trash2} label="Geçmişi temizle" onPress={clearHistory} /> : null}
      />
      <Card padded={history.length === 0}>
        {history.length === 0 ? (
          <View style={s.empty}>
            <Layers size={32} color={colors.textFaint} />
            <Body dim style={s.center}>
              Henüz bir ses algılanmadı.{'\n'}Algılanan sesler burada listelenir.
            </Body>
          </View>
        ) : (
          history.slice(0, 30).map((h, i) => {
            const v = visualFor(h.category);
            return (
              <View key={`${h.timestamp}-${h.category}`} style={[s.historyRow, i > 0 && s.historyBorder]}>
                <IconBadge icon={v.icon} color={v.color} size={42} />
                <View style={s.flex1}>
                  <Text style={[s.historyTitle, h.danger && s.dangerText]}>{titleOf(h)}</Text>
                  <Text style={s.historyMeta}>
                    {[historyDetail(h), ago(h.timestamp)].filter(Boolean).join('  ·  ')}
                  </Text>
                </View>
                <Text style={s.historyTime}>{timeOf(h.timestamp)}</Text>
              </View>
            );
          })
        )}
      </Card>
    </Screen>
  );
}

// ---------------------------------------------------------------------------------------------

/** Büyük dinleme düğmesi; dinlerken dışa doğru yayılan dalgalar. */
function ListenHero({ running, onPress }: { running: boolean; onPress: () => void }) {
  const waves = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;

  useEffect(() => {
    if (!running) {
      waves.forEach(w => w.setValue(0));
      return;
    }
    const loops = waves.map((w, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 700),
          Animated.timing(w, { toValue: 1, duration: 2100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(w, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [running, waves]);

  const tint = running ? colors.accent : colors.textFaint;
  const Icon = running ? Ear : MicOff;

  return (
    <Card style={s.hero}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={running ? 'Dinlemeyi durdur' : 'Dinlemeyi başlat'}
        onPress={onPress}
        style={s.heroPress}>
        <View style={s.orbWrap}>
          {waves.map((w, i) => (
            <Animated.View
              key={i}
              style={[
                s.wave,
                {
                  borderColor: tint,
                  opacity: w.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
                  transform: [{ scale: w.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
                },
              ]}
            />
          ))}
          <View style={[s.orbOuter, { backgroundColor: soft(tint, 0.14) }]}>
            <View style={[s.orb, { backgroundColor: running ? colors.accent : colors.surfaceRaised }]}>
              <Icon size={56} color={running ? '#04201C' : colors.textDim} strokeWidth={2} />
            </View>
          </View>
        </View>
        <Text style={s.heroTitle}>{running ? 'Dinliyor' : 'Dinleme kapalı'}</Text>
        <Text style={s.heroText}>
          {running ? 'Çevrenizdeki sesleri sizin için takip ediyor' : 'Başlatmak için dokunun'}
        </Text>
      </Pressable>
    </Card>
  );
}

const BARS = 28;

/** Ses seviyesini gösteren ekolayzer çubukları + en olası etiketler. */
function LiveCard({ level }: { level: Level | null }) {
  // -80 dB → 0, -15 dB → 1
  const meter = level ? Math.min(1, Math.max(0, (level.db + 80) / 65)) : 0;
  const bars = Array.from({ length: BARS }, (_, i) => {
    const shape = 0.35 + 0.65 * Math.sin((i / (BARS - 1)) * Math.PI);
    const jitter = 0.75 + 0.25 * Math.abs(Math.sin(i * 12.9898 + (level?.db ?? 0)));
    return Math.max(0.06, meter * shape * jitter);
  });
  const barColor = meter > 0.7 ? colors.warning : colors.accent;

  return (
    <>
      <Section title="Şu an duyulan" right={<Chip label={level ? `${Math.round(level.db)} dB` : '—'} />} />
      <Card>
        {level?.selfPlaying ? (
          <View style={s.selfPlaying}>
            <Clapperboard size={18} color={colors.warning} />
            <Text style={s.selfPlayingText}>Telefonunuz video ya da müzik çalıyor; bu sırada algılama duraklatıldı.</Text>
          </View>
        ) : null}
        <View style={s.bars} accessibilityLabel={`Ses seviyesi ${Math.round(level?.db ?? -90)} desibel`}>
          {bars.map((h, i) => (
            <View
              key={i}
              style={[s.bar, { height: `${h * 100}%`, backgroundColor: barColor, opacity: 0.35 + h * 0.65 }]}
            />
          ))}
        </View>
        {level?.top.length ? (
          <View style={s.labels}>
            {level.top.map((t, i) => (
              <View key={t.label} style={s.labelRow}>
                <Text style={[s.labelName, i === 0 && s.labelFirst]} numberOfLines={1}>
                  {trLabel(t.label)}
                </Text>
                <View style={s.labelTrack}>
                  <View style={[s.labelFill, { width: `${Math.round(t.score * 100)}%` }]} />
                </View>
                <Text style={s.labelPct}>%{Math.round(t.score * 100)}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Body dim style={s.quiet}>
            Ortam sessiz
          </Body>
        )}
      </Card>
    </>
  );
}

function OverlayPrompt() {
  const granted = useOverlayPermission();
  if (granted !== false) {
    return null;
  }
  return (
    <Banner
      icon={Smartphone}
      color={colors.warning}
      title="Tam ekran uyarı için izin gerekli"
      text={
        'Telefonu kullanırken uyarılar yalnızca üstte küçük bir bildirim olarak çıkıyor. "Diğer uygulamaların üzerinde göster" iznini verin.'
      }
      action={<Button label="İzni ver" variant="warning" size="sm" onPress={() => Seslen.openOverlaySettings()} />}
    />
  );
}

function LastAlert({ d, onClose }: { d: Detection; onClose: () => void }) {
  const v = visualFor(d.category);
  const color = d.danger ? colors.danger : v.color;
  return (
    <View
      style={[s.last, { backgroundColor: soft(color, 0.16), borderColor: soft(color, 0.5) }]}
      accessibilityRole="alert">
      <IconBadge icon={v.icon} color={color} size={52} filled />
      <View style={s.flex1}>
        <Text style={s.lastOver}>SON UYARI · {timeOf(d.timestamp)}</Text>
        <Text style={s.lastTitle}>{titleOf(d)}</Text>
      </View>
      <IconButton icon={X} label="Kapat" onPress={onClose} color={colors.text} />
    </View>
  );
}

const ORB = 132;

const s = StyleSheet.create({
  selfPlaying: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    marginBottom: space.md,
    borderRadius: radius.md,
    backgroundColor: soft(colors.warning, 0.12),
  },
  selfPlayingText: { ...type.caption, color: colors.warning, flex: 1, lineHeight: 18 },
  flex1: { flex: 1 },
  center: { textAlign: 'center' },
  dangerText: { color: colors.danger },
  hero: { paddingVertical: space.xxl, alignItems: 'center', overflow: 'hidden' },
  heroPress: { alignItems: 'center', alignSelf: 'stretch' },
  orbWrap: { width: ORB * 1.7, height: ORB * 1.5, alignItems: 'center', justifyContent: 'center' },
  wave: { position: 'absolute', width: ORB, height: ORB, borderRadius: ORB / 2, borderWidth: 2 },
  orbOuter: {
    width: ORB + 28,
    height: ORB + 28,
    borderRadius: (ORB + 28) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orb: { width: ORB, height: ORB, borderRadius: ORB / 2, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { ...type.display, color: colors.text, marginTop: space.sm },
  heroText: { ...type.body, color: colors.textDim, marginTop: space.xs, textAlign: 'center' },
  bars: { height: 72, flexDirection: 'row', alignItems: 'center', gap: 4 },
  bar: { flex: 1, borderRadius: 3 },
  labels: { marginTop: space.lg, gap: space.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  labelName: { ...type.body, color: colors.textDim, width: 120 },
  labelFirst: { color: colors.text, fontWeight: '600' },
  labelTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  labelFill: { height: '100%', borderRadius: 4, backgroundColor: colors.primary },
  labelPct: { ...type.caption, color: colors.textDim, width: 40, textAlign: 'right' },
  quiet: { marginTop: space.md },
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  historyBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  historyTitle: { ...type.headline, color: colors.text },
  historyMeta: { ...type.caption, color: colors.textDim, marginTop: 2 },
  historyTime: { ...type.caption, color: colors.textFaint },
  last: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  lastOver: { ...type.overline, color: colors.textDim, fontSize: 11 },
  lastTitle: { ...type.title, color: colors.text, marginTop: 2 },
});
