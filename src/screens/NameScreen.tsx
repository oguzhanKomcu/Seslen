import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  CircleAlert,
  CircleCheck,
  Download,
  Mic,
  Plus,
  RotateCcw,
  ShieldCheck,
  Speech,
  Trash2,
} from 'lucide-react-native';
import { Banner, Body, Button, Card, Chip, IconBadge, IconButton, Screen, Section, ToggleRow } from '../components/ui';
import { useSeslen } from '../state/SeslenContext';
import { ModelProgress, NamePlan, Seslen } from '../native/Seslen';
import { colors, radius, soft, space, type } from '../theme';

const NAME_COLOR = '#2DD4BF';

function withoutKey<T>(o: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
}

export function NameScreen() {
  const { config, updateConfig } = useSeslen();
  const [model, setModel] = useState<ModelProgress>({ state: 'missing', progress: 0 });
  const [draft, setDraft] = useState('');
  const [plans, setPlans] = useState<Record<string, NamePlan>>({});
  const [teaching, setTeaching] = useState<string | null>(null);
  const namesKey = (config?.names.join('|') ?? '') + JSON.stringify(config?.nameAliases ?? {});

  useEffect(() => {
    Seslen.getNameModelStatus().then(state => setModel(m => ({ ...m, state })));
    return Seslen.onModelProgress(p => {
      setModel(p);
      if (p.state === 'error') {
        Alert.alert('İndirme başarısız', p.error ?? 'Bilinmeyen hata');
      }
    });
  }, []);

  // Her isim için modelin onu tanıyıp tanımadığını kontrol et
  useEffect(() => {
    if (model.state !== 'ready' || !config?.names.length) {
      setPlans({});
      return;
    }
    let alive = true;
    Seslen.checkNames(config?.names ?? [])
      .then(list => alive && setPlans(Object.fromEntries(list.map(p => [p.name, p]))))
      .catch(() => alive && setPlans({}));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.state, namesKey]);

  if (!config) {
    return null;
  }

  /**
   * "İsmimi öğret": biri ismi söylerken 3 sn dinler. Model ismi doğru duyduysa bir şey yapmaz;
   * farklı duyduysa (ör. "olsan") o söylenişi bu isim için öğrenir. Öğrenilen söyleniş yalnızca
   * tek başına söylendiğinde isim sayılır.
   */
  const teach = async (n: string) => {
    setTeaching(n);
    try {
      const heard = await Seslen.listenForName(3);
      const text = heard.map(h => h.word).join(' ');
      const plan = plans[n];
      if (!text) {
        Alert.alert('Bir şey duyulmadı', 'Telefona daha yakından ve normal bir sesle tekrar deneyin.');
      } else if (plan?.phrase && heard.length <= 3 && ` ${text} `.includes(` ${plan.phrase} `)) {
        Alert.alert('Tanındı', `Model "${n}" ismini doğru duydu. Birkaç kez daha deneyebilirsiniz.`);
      } else if (heard.length > 3) {
        Alert.alert('Çok uzun', `Duyulan: "${text}"\n\nSadece ismi, tek başına söyleyin.`);
      } else {
        const current = config.nameAliases[n] ?? [];
        if (!current.includes(text)) {
          await updateConfig({ nameAliases: { ...config.nameAliases, [n]: [...current, text].slice(-8) } });
        }
        Alert.alert(
          'Öğrenildi',
          `Model "${n}" ismini "${text}" olarak duyuyor. Bu söyleniş artık tek başına söylendiğinde "${n}" sayılacak.`,
        );
      }
    } catch (e: any) {
      Alert.alert('Dinlenemedi', e?.message ?? String(e));
    } finally {
      setTeaching(null);
    }
  };

  const removeName = (n: string) => {
    updateConfig({ names: config.names.filter(x => x !== n), nameAliases: withoutKey(config.nameAliases, n) });
  };

  const addName = () => {
    const name = draft.trim();
    if (!name || config.names.some(n => n.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) {
      return;
    }
    updateConfig({ names: [...config.names, name] });
    setDraft('');
  };

  const ready = model.state === 'ready';
  const busy = model.state === 'downloading' || model.state === 'extracting';
  const canEnable = ready && config.names.length > 0;

  return (
    <Screen>
      {/* Ana anahtar */}
      <Card>
        <ToggleRow
          icon={Speech}
          color={NAME_COLOR}
          title="İsim algılama"
          subtitle={
            !ready
              ? 'Önce Türkçe dil modelini indirin'
              : config.names.length === 0
              ? 'Önce en az bir isim ekleyin'
              : config.nameDetection
              ? 'Adınız söylendiğinde tek uzun titreşimle uyarır'
              : 'Kapalı'
          }
          value={config.nameDetection}
          onChange={v => {
            if (v && !canEnable) {
              Alert.alert('Seslen', 'İsim algılama için önce modeli indirip bir isim ekleyin.');
              return;
            }
            updateConfig({ nameDetection: v });
          }}
        />
      </Card>

      {/* 1. Model */}
      <Section title="1 · Türkçe dil modeli" />
      <Card>
        {ready ? (
          <View style={s.modelRow}>
            <IconBadge icon={CircleCheck} color={colors.success} size={40} />
            <View style={s.flex1}>
              <Text style={s.rowTitle}>Model hazır</Text>
              <Text style={s.rowSub}>İnternetsiz, telefonunuzda çalışır</Text>
            </View>
            <IconButton
              icon={Trash2}
              label="Modeli sil"
              color={colors.danger}
              onPress={() =>
                Alert.alert('Model silinsin mi?', 'İsim algılama, model yeniden indirilene kadar çalışmaz.', [
                  { text: 'Vazgeç', style: 'cancel' },
                  {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: () => Seslen.deleteNameModel().then(() => setModel({ state: 'missing', progress: 0 })),
                  },
                ])
              }
            />
          </View>
        ) : (
          <View style={s.gap}>
            <Body dim>Bir kereye mahsus yaklaşık 35 MB indirilir. Wi-Fi önerilir.</Body>
            {busy ? (
              <View style={s.progressBg}>
                <View style={[s.progressFill, { width: `${Math.round(model.progress * 100)}%` }]} />
              </View>
            ) : null}
            <Button
              icon={Download}
              block
              label={
                model.state === 'downloading'
                  ? `İndiriliyor… %${Math.round(model.progress * 100)}`
                  : model.state === 'extracting'
                  ? 'Açılıyor…'
                  : 'Modeli indir'
              }
              disabled={busy}
              onPress={() => Seslen.downloadNameModel()}
            />
          </View>
        )}
      </Card>

      {/* 2. İsimler */}
      <Section title="2 · Dinlenecek isimler" />
      <Card>
        <Body dim>Adınız, takma adınız ya da "anne", "baba" gibi size seslenilen kelimeler.</Body>
        <View style={s.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="İsim ekle (ör. Ayşe)"
            placeholderTextColor={colors.textFaint}
            style={s.input}
            onSubmitEditing={addName}
            returnKeyType="done"
            accessibilityLabel="Yeni isim"
          />
          <Button icon={Plus} label="Ekle" onPress={addName} disabled={!draft.trim()} />
        </View>
      </Card>

      {config.names.map(n => {
        const plan = plans[n];
        const aliases = config.nameAliases[n] ?? [];
        const unknown = plan?.phrase === null && aliases.length === 0;
        return (
          <Card key={n}>
            <View style={s.nameHead}>
              <View style={[s.avatar, { backgroundColor: soft(NAME_COLOR) }]}>
                <Text style={s.avatarText}>{n.slice(0, 1).toLocaleUpperCase('tr')}</Text>
              </View>
              <View style={s.flex1}>
                <Text style={s.name}>{n}</Text>
                <View style={s.statusRow}>
                  {!ready ? null : !plan ? (
                    <Text style={s.rowSub}>Kontrol ediliyor…</Text>
                  ) : unknown ? (
                    <>
                      <CircleAlert size={14} color={colors.warning} />
                      <Text style={[s.rowSub, { color: colors.warning }]}>Model bu ismi tanımıyor — öğretin</Text>
                    </>
                  ) : (
                    <>
                      <CircleCheck size={14} color={colors.success} />
                      <Text style={s.rowSub}>
                        {plan.phrase && plan.phrase !== n.toLocaleLowerCase('tr')
                          ? `"${plan.phrase}" olarak dinleniyor`
                          : 'Tanınıyor'}
                      </Text>
                    </>
                  )}
                </View>
              </View>
              <IconButton icon={Trash2} label={`${n} ismini kaldır`} color={colors.textFaint} onPress={() => removeName(n)} />
            </View>

            {aliases.length ? (
              <View style={s.aliases}>
                <Text style={s.aliasLabel}>Öğrenilen söylenişler</Text>
                <View style={s.chips}>
                  {aliases.map(a => (
                    <Chip key={a} label={a} color={NAME_COLOR} />
                  ))}
                </View>
              </View>
            ) : null}

            {ready ? (
              <View style={s.actions}>
                <Button
                  icon={Mic}
                  size="sm"
                  variant={teaching === n ? 'warning' : 'secondary'}
                  label={teaching === n ? `Dinliyor… "${n}" deyin` : 'Öğret'}
                  disabled={teaching !== null}
                  onPress={() => teach(n)}
                />
                {aliases.length ? (
                  <Button
                    icon={RotateCcw}
                    size="sm"
                    variant="ghost"
                    label="Sıfırla"
                    onPress={() => updateConfig({ nameAliases: withoutKey(config.nameAliases, n) })}
                  />
                ) : null}
              </View>
            ) : null}
          </Card>
        );
      })}

      {ready && config.names.length ? (
        <Body dim style={s.tip}>
          İpucu: Bir isim kaçıyorsa "Öğret"e basın ve biri ismi 3 saniye içinde tek başına söylesin. Birkaç kez
          tekrarlayın.
        </Body>
      ) : null}

      <Banner
        icon={ShieldCheck}
        color={colors.accent}
        title="Gizlilik"
        text="Konuşmalar kaydedilmez ve hiçbir yere gönderilmez. Tüm tanıma telefonunuzda yapılır."
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  flex1: { flex: 1 },
  gap: { gap: space.md },
  modelRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowTitle: { ...type.headline, color: colors.text },
  rowSub: { ...type.caption, color: colors.textDim },
  progressBg: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 4 },
  inputRow: { flexDirection: 'row', alignItems: 'center', marginTop: space.md, gap: space.sm },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    color: colors.text,
    fontSize: 16,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: 12,
  },
  nameHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 20, fontWeight: '800', color: NAME_COLOR },
  name: { ...type.title, color: colors.text },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  aliases: { marginTop: space.md, gap: space.sm },
  aliasLabel: { ...type.caption, color: colors.textFaint },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  tip: { fontSize: 14, paddingHorizontal: space.xs },
});
