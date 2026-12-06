package com.seslen.audio

/** Bir pencerede eşiği geçen kategori. */
data class CategoryHit(val category: SoundCategory, val label: String, val score: Float)

/**
 * YAMNet'in birbirine karıştırdığı kategorileri ayırır.
 *
 * Telefon zil sesi YAMNet'te çoğu zaman hem "Telephone/Ringtone" hem de genel "Alarm" olarak
 * etiketlenir; bu da her telefon çalışında yangın alarmı uyarısı veriyordu (cihaz kayıtları,
 * 06.12.2026). Kural: son [PHONE_MEMORY_MS] içinde telefon sesi duyulduysa, genel alarm
 * etiketleri ("alarm", "buzzer", "alarm clock") alarm sayılmaz. Duman/yangın alarmına özgü
 * etiketler ise her zaman geçerlidir; gerçek bir yangın alarmı asla bastırılmaz.
 */
class CategoryResolver {
  companion object {
    /** Yalnızca duman/yangın alarmına özgü etiketler. */
    val SPECIFIC_ALARM_LABELS = setOf("smoke detector, smoke alarm", "fire alarm")

    /** Telefon skoru bunun üstündeyse "yakında telefon çalıyor" sayılır (uyarı eşiğinden düşük). */
    const val PHONE_PRESENT = 0.15f
    const val PHONE_MEMORY_MS = 10_000L
  }

  private var lastPhoneSeen = Long.MIN_VALUE / 2

  /**
   * @param best her kategori için en yüksek skorlu etiket ve skoru (kategori kapalı olsa bile verilmeli;
   *   telefonun varlığını takip etmek için gerekir)
   * @return eşiği geçen ve çakışma kurallarından geçen kategoriler
   */
  fun resolve(best: Map<SoundCategory, Pair<String, Float>>, threshold: Float, now: Long): List<CategoryHit> {
    val phone = best[SoundCategory.PHONE]?.second ?: 0f
    if (phone >= PHONE_PRESENT) lastPhoneSeen = now
    val phoneNearby = now - lastPhoneSeen < PHONE_MEMORY_MS

    return best.mapNotNull { (c, ls) ->
      val (label, score) = ls
      when {
        score < threshold -> null
        c == SoundCategory.ALARM && phoneNearby && label.lowercase() !in SPECIFIC_ALARM_LABELS -> null
        else -> CategoryHit(c, label, score)
      }
    }
  }
}
