import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  BatteryCharging,
  BatteryLow,
  Clapperboard,
  Clock,
  Flashlight,
  Gauge,
  Lock,
  Maximize,
  Sparkles,
  Vibrate,
  VolumeX,
  Watch,
  Zap,
} from 'lucide-react-native';
import { Banner, Button, Card, Divider, Screen, Section, Stepper, ToggleRow } from '../components/ui';
import { useSeslen } from '../state/SeslenContext';
import { Seslen } from '../native/Seslen';
import { colors, space, type } from '../theme';
import { useOverlayPermission } from '../state/useOverlayPermission';

export function SettingsScreen() {
  const { config, updateConfig } = useSeslen();
  const [fsiAllowed, setFsiAllowed] = useState(true);
  const overlay = useOverlayPermission();

  useEffect(() => {
    Seslen.canUseFullScreenIntent().then(setFsiAllowed);
  }, []);

  if (!config) {
    return null;
  }

  return (
    <Screen>
      <Section title="Uyarı türleri" />
      <Card>
        <ToggleRow
          icon={Vibrate}
          color="#A78BFA"
          title="Titreşim"
          subtitle="Her ses için farklı desen"
          value={config.vibrate}
          onChange={v => updateConfig({ vibrate: v })}
        />
        <Divider />
        <ToggleRow
          icon={Flashlight}
          color="#FBBF24"
          title="Kamera flaşı"
          subtitle="Arka flaş yanıp söner"
          value={config.flash}
          onChange={v => updateConfig({ flash: v })}
        />
        <Divider />
        <ToggleRow
          icon={Maximize}
          color="#F43F5E"
          title="Tam ekran uyarı"
          subtitle="Ekran kapalıyken de açılır, TAMAM'a basana kadar titreşir"
          value={config.fullScreen}
          onChange={v => updateConfig({ fullScreen: v })}
        />
        <Divider />
        <View style={s.info}>
          <Watch size={18} color={colors.textDim} />
          <Text style={s.infoText}>Uyarılar bildirim olarak da gelir; bağlı Wear OS saatinizde de titreşir.</Text>
        </View>
      </Card>

      {config.fullScreen && overlay === false ? (
        <Banner
          icon={Maximize}
          color={colors.warning}
          title="Bir izin eksik"
          text={'Telefon kullanılırken de tam ekran açılması için "Diğer uygulamaların üzerinde göster" izni gerekli.'}
          action={<Button size="sm" variant="warning" label="İzni ver" onPress={() => Seslen.openOverlaySettings()} />}
        />
      ) : null}
      {config.fullScreen && !fsiAllowed ? (
        <Banner
          icon={Maximize}
          color={colors.warning}
          title="Tam ekran izni kapalı"
          text="Android bu uygulamanın tam ekran uyarı göstermesine şu an izin vermiyor."
          action={
            <Button size="sm" variant="warning" label="İzni aç" onPress={() => Seslen.openFullScreenIntentSettings()} />
          }
        />
      ) : null}

      <Section title="Hassasiyet" />
      <Card>
        <ToggleRow
          icon={Clapperboard}
          color={colors.warning}
          title="Telefonun kendi sesini yok say"
          subtitle="Reels, video ya da müzik hoparlörden çalarken uyarı vermez. Kulaklık takılıysa dinlemeye devam eder."
          value={config.ignoreSelfPlayback}
          onChange={v => updateConfig({ ignoreSelfPlayback: v })}
        />
        <Divider />
        <Stepper
          icon={Gauge}
          color={colors.primary}
          title="Güven eşiği"
          subtitle="Düşük: daha çok uyarı, daha çok yanlış alarm"
          value={config.threshold}
          display={`%${Math.round(config.threshold * 100)}`}
          step={0.05}
          min={0.15}
          max={0.9}
          onChange={v => updateConfig({ threshold: v })}
        />
        <Divider />
        <Stepper
          icon={VolumeX}
          color="#60A5FA"
          title="Gürültü filtresi"
          subtitle="Bu seviyenin altındaki sesler (rüzgâr, uğultu) yok sayılır"
          value={config.minDb}
          display={`${Math.round(config.minDb)} dB`}
          step={5}
          min={-80}
          max={-20}
          onChange={v => updateConfig({ minDb: v })}
        />
        <Divider />
        <Stepper
          icon={Sparkles}
          color="#FACC15"
          title="Özel ses benzerliği"
          subtitle="Yüksek: yalnızca kayda çok benzeyen sesler"
          value={config.customThreshold}
          display={`%${Math.round(config.customThreshold * 100)}`}
          step={0.02}
          min={0.6}
          max={0.98}
          onChange={v => updateConfig({ customThreshold: v })}
        />
        <Divider />
        <Stepper
          icon={Clock}
          color={colors.accent}
          title="Tekrar bekleme"
          subtitle="Aynı ses için iki uyarı arası en kısa süre"
          value={config.cooldownMs}
          display={`${Math.round(config.cooldownMs / 1000)} sn`}
          step={1000}
          min={2000}
          max={30000}
          onChange={v => updateConfig({ cooldownMs: v })}
        />
      </Card>

      <Section title="Pil" />
      <Card>
        <ToggleRow
          icon={BatteryLow}
          color={colors.success}
          title="Pil tasarrufu"
          subtitle="Pil azalınca yalnızca tehlike seslerini dinler; isim, özel sesler ve flaş kapanır"
          value={config.batterySaver}
          onChange={v => updateConfig({ batterySaver: v })}
        />
        {config.batterySaver ? (
          <>
            <Divider />
            <Stepper
              icon={BatteryCharging}
              color={colors.success}
              title="Devreye girme seviyesi"
              value={config.lowBatteryLevel}
              display={`%${config.lowBatteryLevel}`}
              step={5}
              min={5}
              max={50}
              onChange={v => updateConfig({ lowBatteryLevel: v })}
            />
          </>
        ) : null}
        <Divider />
        <View style={s.info}>
          <Zap size={18} color={colors.textDim} />
          <Text style={s.infoText}>
            Sessiz ortamda saniyede bir, ses olduğunda saniyede iki kez analiz yapılır. İsim algılama yalnızca konuşma
            duyulduğunda çalışır.
          </Text>
        </View>
      </Card>

      <Banner
        icon={BatteryCharging}
        color={colors.primary}
        title="Kesintisiz çalışma"
        text="Bazı telefonlar arka plandaki uygulamaları kapatır. Ekran kapalıyken de çalışması için Seslen'i pil optimizasyonundan muaf tutun."
        action={
          <Button size="sm" variant="secondary" label="Pil ayarlarını aç" onPress={() => Seslen.openBatterySettings()} />
        }
      />

      <Banner
        icon={Lock}
        color={colors.accent}
        title="Gizlilik"
        text="Tüm ses analizi telefonunuzda yapılır. Ses kaydedilmez ve internete gönderilmez. İnternet yalnızca isim modelini bir kez indirmek için kullanılır."
      />

      <Text style={s.version}>Seslen · sürüm 0.1</Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.sm },
  infoText: { ...type.caption, color: colors.textDim, flex: 1, lineHeight: 18 },
  version: { ...type.caption, color: colors.textFaint, textAlign: 'center', marginTop: space.md },
});
