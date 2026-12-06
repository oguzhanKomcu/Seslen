# Seslen

İşitme engelliler için çevresel sesleri (kapı zili, korna, siren, alarm, bebek ağlaması, isim…) algılayıp
**titreşim, kamera flaşı, tam ekran uyarı ve akıllı saat bildirimine** dönüştüren React Native uygulaması.

Tüm ses analizi **cihaz üzerinde** yapılır; ses kaydedilmez ve internete gönderilmez.

## Özellikler

| Özellik | Nasıl |
|---|---|
| Çevresel ses tanıma | Google **YAMNet** (MediaPipe Audio Classifier), 521 AudioSet sınıfı, çevrimdışı |
| İsim algılama | **Vosk** Türkçe küçük model + kısıtlı gramer (yalnızca seçilen isimler) — tam konuşma-yazı yok |
| Özel sesler (kendi kapı ziliniz) | 4 sn kayıt → YAMNet skor vektörü "parmak izi" → kosinüs benzerliği |
| 7/24 dinleme | Android **Foreground Service** (`microphone` tipi) + partial wake lock |
| Uyarılar | Kategoriye özel titreşim deseni, arka flaş yanıp sönmesi, kilit ekranında tam ekran uyarı, bildirim (Wear OS'a yansır) |
| Gürültü filtresi | dBFS eşiği (rüzgâr/uğultu), güven eşiği, kategori başına tekrar bekleme süresi, isim için basit VAD |
| Pil tasarrufu | Sakin ortamda ~1 sn'de bir analiz, ses varken 0.5 sn; Vosk yalnızca YAMNet konuşma duyunca çalışır (1.5 sn geriye dönük tampon); pil %20 altında ve şarjda değilken yalnızca tehlike sesleri; uygulama arka plandayken arayüze canlı veri gönderilmez |

### Titreşim desenleri

| Ses | Desen |
|---|---|
| Kapı zili / kapı vurma | iki uzun `— —` |
| Korna, cam kırılması | hızlı kesik `• • • • •` |
| Siren | acil durum deseni |
| İsim | tek uzun, yumuşak `———` |

## Proje yapısı

```
App.tsx                         Sekmeli ana arayüz
src/native/Seslen.ts            Yerel modülün tipli JS sarmalayıcısı
src/state/SeslenContext.tsx     Uygulama durumu (dinleme, ayarlar, geçmiş)
src/screens/                    Ana Sayfa, Sesler, İsmim, Özel, Ayarlar
android/app/src/main/java/com/seslen/
  SeslenModule.kt               React Native köprüsü
  audio/SeslenListenerService   Ön plan servisi: mikrofon → YAMNet + Vosk
  audio/YamnetClassifier        MediaPipe AudioClassifier sarmalayıcısı
  audio/NameSpotter             Vosk isim algılama + model indirme
  audio/AlertDispatcher         Titreşim, flaş, bildirim, tam ekran
  audio/AlertActivity           Kilit ekranı üstünde yüksek kontrastlı uyarı
  audio/SoundCategory           Kategoriler, YAMNet etiketleri, titreşim desenleri
```

## Çalıştırma (Android)

Gerekenler: Node 22+, JDK 17, Android SDK. Hedef cihaz: Android 9 (API 28) ve üzeri. İlk derleme YAMNet modelini (~4 MB) Google'ın MediaPipe model
deposundan `android/app/src/main/assets/` içine indirir.

```powershell
npm install
npm run android
```

Gerçek bir telefonda test edin: emülatör mikrofonu, titreşim ve flaş sınırlıdır.

İsim algılama için uygulamada **İsmim → Modeli indir** (Türkçe Vosk modeli, ~35 MB, bir kez).

## Bilinen sınırlar / yol haritası

- **iOS**: JS arayüzü hazır, yerel modül (AVAudioEngine + Core ML/YAMNet + CoreHaptics) henüz yazılmadı;
  derlemek için macOS + Xcode gerekir. iOS arka planda sürekli mikrofon kullanımını kısıtlar.
- **Android 14+**: tam ekran uyarı izni (`USE_FULL_SCREEN_INTENT`) bazı cihazlarda kullanıcı tarafından
  açılmalıdır — Ayarlar ekranı kısayol gösterir.
- Mikrofon servisi Android 14+ kısıtları nedeniyle telefon açılışında otomatik başlamaz; uygulamadan başlatılır.
- Apple Watch desteği iOS modülüyle birlikte gelecek.
