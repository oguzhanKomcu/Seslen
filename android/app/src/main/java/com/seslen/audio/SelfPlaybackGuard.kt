package com.seslen.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioManager

/**
 * Telefonun kendi hoparlöründen çalan sesleri (Reels, YouTube, oyun...) ayırt eder.
 *
 * Mikrofon, telefonun kendi hoparlörünü çok yakından ve yüksek sesle duyar: videodaki bebek ağlaması
 * ya da siren gerçek bir sesmiş gibi algılanır. Telefon medya çalarken (kulaklık takılı değilse)
 * algılama duraklatılır. Kulaklık/Bluetooth varsa ses odaya yayılmadığı için dinlemeye devam edilir.
 */
class SelfPlaybackGuard(ctx: Context) {
  companion object {
    /** Bu kullanım türleri hoparlörden "içerik" çalar. Zil sesi, alarm, bildirim sayılmaz. */
    val MEDIA_USAGES = setOf(
      AudioAttributes.USAGE_MEDIA,
      AudioAttributes.USAGE_GAME,
      AudioAttributes.USAGE_UNKNOWN,
    )

    /** Ses bu cihazlardan birine gidiyorsa oda hoparlörden duymaz. */
    val PRIVATE_OUTPUTS = setOf(
      AudioDeviceInfo.TYPE_WIRED_HEADSET,
      AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
      AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
      AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
      AudioDeviceInfo.TYPE_USB_HEADSET,
      AudioDeviceInfo.TYPE_HEARING_AID,
      26, // TYPE_BLE_HEADSET (API 31)
    )

    /** Çalma durduktan sonra yankı ve tampon için bekleme. */
    const val TAIL_MS = 1500L

    /**
     * Saf karar fonksiyonu (birim testli).
     * @return yeni "son çalma zamanı" ve şu an susturulup susturulmayacağı.
     */
    fun decide(
      usages: Collection<Int>,
      musicActive: Boolean,
      privateOutput: Boolean,
      lastPlayingAt: Long,
      now: Long,
    ): Pair<Long, Boolean> {
      val playing = !privateOutput && (musicActive || usages.any { it in MEDIA_USAGES })
      val last = if (playing) now else lastPlayingAt
      return last to (playing || (lastPlayingAt > 0 && now - lastPlayingAt < TAIL_MS))
    }
  }

  private val am = ctx.getSystemService(AudioManager::class.java)
  private var lastPlayingAt = 0L
  private var lastCheck = 0L
  private var cached = false

  /** Telefon şu an kendi hoparlöründen medya çalıyor mu (ya da az önce durdu mu)? */
  fun isSelfPlaying(now: Long): Boolean {
    if (now - lastCheck < 400) return cached
    lastCheck = now
    val usages = runCatching {
      am.activePlaybackConfigurations.map { it.audioAttributes.usage }
    }.getOrDefault(emptyList())
    val privateOutput = runCatching {
      am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in PRIVATE_OUTPUTS }
    }.getOrDefault(false)
    val (last, mute) = decide(usages, am.isMusicActive, privateOutput, lastPlayingAt, now)
    lastPlayingAt = last
    cached = mute
    return mute
  }
}
