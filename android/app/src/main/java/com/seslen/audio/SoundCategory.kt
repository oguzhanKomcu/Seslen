package com.seslen.audio

/**
 * Seslen'in kullanıcıya gösterdiği ses kategorileri.
 *
 * [labels] YAMNet (AudioSet) sınıf adlarıdır; MediaPipe AudioClassifier bu adları
 * `categoryName` olarak döndürür. Bir kategorinin skoru, etiketlerinden en yüksek olanıdır.
 */
enum class SoundCategory(
  val id: String,
  val title: String,
  val emoji: String,
  val color: Int,
  val danger: Boolean,
  /** Titreşim zamanlaması (ms): bekle, titreş, bekle, titreş... */
  val vibration: LongArray,
  /** Her titreşim adımı için genlik (0-255). [vibration] ile aynı uzunlukta. */
  val amplitudes: IntArray,
  val labels: Set<String>,
) {
  DOOR(
    "door", "Kapı Zili / Kapı Çalınıyor", "🔔", 0xFF1565C0.toInt(), false,
    longArrayOf(0, 800, 300, 800),
    intArrayOf(0, 255, 0, 255),
    setOf("doorbell", "ding-dong", "knock"),
  ),
  HORN(
    "horn", "Araç Kornası", "🚗", 0xFFC62828.toInt(), true,
    longArrayOf(0, 120, 80, 120, 80, 120, 80, 120, 80, 120, 80, 120),
    intArrayOf(0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255),
    setOf("vehicle horn, car horn, honking", "air horn, truck horn", "toot", "car alarm"),
  ),
  SIREN(
    "siren", "Siren / Acil Durum Aracı", "🚨", 0xFFB71C1C.toInt(), true,
    longArrayOf(0, 150, 100, 150, 100, 150, 100, 600, 150, 150, 100, 150, 100, 150),
    intArrayOf(0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255),
    setOf(
      "siren", "police car (siren)", "ambulance (siren)",
      "fire engine, fire truck (siren)", "civil defense siren", "emergency vehicle",
    ),
  ),
  ALARM(
    "alarm", "Yangın / Duman Alarmı", "🔥", 0xFFE65100.toInt(), true,
    longArrayOf(0, 300, 100, 300, 100, 300, 100, 300, 100, 300),
    intArrayOf(0, 255, 0, 255, 0, 255, 0, 255, 0, 255),
    setOf("smoke detector, smoke alarm", "fire alarm", "alarm", "alarm clock", "buzzer"),
  ),
  BABY(
    "baby", "Bebek Ağlıyor", "👶", 0xFF6A1B9A.toInt(), false,
    longArrayOf(0, 400, 200, 400, 200, 400),
    intArrayOf(0, 200, 0, 200, 0, 200),
    setOf("baby cry, infant cry", "crying, sobbing"),
  ),
  DOG(
    "dog", "Köpek Havlıyor", "🐕", 0xFF4E342E.toInt(), false,
    longArrayOf(0, 300, 200, 300),
    intArrayOf(0, 180, 0, 180),
    setOf("dog", "bark", "yip", "bow-wow", "growling"),
  ),
  PHONE(
    "phone", "Telefon Çalıyor", "📞", 0xFF2E7D32.toInt(), false,
    longArrayOf(0, 500, 250, 500, 250, 500),
    intArrayOf(0, 200, 0, 200, 0, 200),
    setOf("telephone bell ringing", "ringtone", "telephone"),
  ),
  GLASS(
    "glass", "Cam Kırılması", "💥", 0xFFAD1457.toInt(), true,
    longArrayOf(0, 100, 60, 100, 60, 100, 60, 100, 60, 100),
    intArrayOf(0, 255, 0, 255, 0, 255, 0, 255, 0, 255),
    setOf("shatter", "glass", "breaking"),
  ),
  NAME(
    "name", "Size Sesleniliyor", "🗣️", 0xFF00838F.toInt(), false,
    longArrayOf(0, 1500),
    intArrayOf(0, 140),
    emptySet(),
  ),
  CUSTOM(
    "custom", "Özel Ses", "⭐", 0xFFF9A825.toInt(), false,
    longArrayOf(0, 600, 200, 200, 200, 600),
    intArrayOf(0, 220, 0, 220, 0, 220),
    emptySet(),
  );

  /** Etikete göre başlık: genel alarm sesleri "yangın" diye gösterilmez. */
  fun titleFor(label: String): String =
    if (this == ALARM && label.lowercase() !in CategoryResolver.SPECIFIC_ALARM_LABELS) "Alarm Çalıyor" else title

  companion object {
    fun fromId(id: String?): SoundCategory? = entries.firstOrNull { it.id == id }

    /** YAMNet tarafından sınıflandırılan kategoriler (isim ve özel ses hariç). */
    val classified: List<SoundCategory> = entries.filter { it.labels.isNotEmpty() }
  }
}
