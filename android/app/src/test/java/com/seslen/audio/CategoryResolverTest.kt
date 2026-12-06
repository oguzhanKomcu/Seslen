package com.seslen.audio

import org.junit.Assert.assertEquals
import org.junit.Test

/** Telefon zil sesi / alarm karışıklığı; skorlar cihaz kayıtlarından (06.12.2026). */
class CategoryResolverTest {
  private fun window(vararg pairs: Pair<SoundCategory, Pair<String, Float>>) = mapOf(*pairs)
  private fun ids(hits: List<CategoryHit>) = hits.map { it.category }.toSet()

  @Test fun ringtoneDoesNotRaiseFireAlarm() {
    val r = CategoryResolver()
    // Aynı pencerede: Telephone 0.98 + Alarm 0.89
    val hits = r.resolve(
      window(
        SoundCategory.PHONE to ("telephone" to 0.98f),
        SoundCategory.ALARM to ("alarm" to 0.89f),
      ),
      0.45f, 1_000,
    )
    assertEquals(setOf(SoundCategory.PHONE), ids(hits))
  }

  @Test fun genericAlarmRightAfterPhoneIsSuppressed() {
    val r = CategoryResolver()
    r.resolve(window(SoundCategory.PHONE to ("ringtone" to 0.67f)), 0.45f, 0)
    // 4.5 sn sonra yalnızca "Alarm" etiketi (telefon zili devam ediyor)
    val hits = r.resolve(
      window(SoundCategory.PHONE to ("telephone" to 0.05f), SoundCategory.ALARM to ("alarm" to 0.89f)),
      0.45f, 4_500,
    )
    assertEquals(emptySet<SoundCategory>(), ids(hits))
  }

  @Test fun realSmokeAlarmIsNeverSuppressed() {
    val r = CategoryResolver()
    val hits = r.resolve(
      window(
        SoundCategory.PHONE to ("telephone" to 0.6f),
        SoundCategory.ALARM to ("smoke detector, smoke alarm" to 0.7f),
      ),
      0.45f, 1_000,
    )
    assertEquals(setOf(SoundCategory.PHONE, SoundCategory.ALARM), ids(hits))
  }

  @Test fun genericAlarmWithoutPhoneStillAlerts() {
    val r = CategoryResolver()
    r.resolve(window(SoundCategory.PHONE to ("telephone" to 0.9f)), 0.45f, 0)
    val hits = r.resolve(
      window(SoundCategory.PHONE to ("telephone" to 0.01f), SoundCategory.ALARM to ("alarm" to 0.8f)),
      0.45f, 15_000,
    )
    assertEquals(setOf(SoundCategory.ALARM), ids(hits))
  }

  @Test fun genericAlarmIsNotCalledFire() {
    assertEquals("Alarm Çalıyor", SoundCategory.ALARM.titleFor("Alarm"))
    assertEquals("Yangın / Duman Alarmı", SoundCategory.ALARM.titleFor("Smoke detector, smoke alarm"))
  }
}
