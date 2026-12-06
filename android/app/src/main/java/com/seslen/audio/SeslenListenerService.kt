package com.seslen.audio

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.seslen.MainActivity
import com.seslen.R
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.sqrt

/**
 * 7/24 dinleme yapan ön plan (foreground) servisi.
 *
 * Tek bir AudioRecord akışı (16 kHz mono PCM) iki motoru besler:
 *  - YAMNet: her 0.5 sn'de son 0.975 sn'lik pencereyi sınıflandırır (çevresel sesler + özel sesler)
 *  - Vosk: yalnızca ses varken kullanıcının adını arar (isim algılama)
 */
class SeslenListenerService : Service() {
  companion object {
    private const val TAG = "Seslen"
    private const val SERVICE_CHANNEL = "seslen_service"
    private const val SERVICE_NOTIFICATION = 1001
    const val ACTION_STOP = "com.seslen.STOP"

    private const val CHUNK = 1600 // 100 ms
    /** Dikkat çekici ses varken: 0.5 sn'de bir sınıflandırma. */
    private const val HOP_FAST = 8000
    /** Sakin ortamda / pil tasarrufunda: ~1 sn'de bir (pencere boyuyla aynı, boşluk kalmaz). */
    private const val HOP_SLOW = YamnetClassifier.WINDOW
    /** Son dikkat çekici sesten sonra hızlı modda kalma süresi. */
    private const val NOTABLE_HOLD_MS = 10_000L
    /** Eşiğin bu oranını geçen skor "dikkat çekici" sayılır ve hızlı moda geçirir. */
    private const val NOTABLE_FACTOR = 0.5f

    /** Vosk'a geriye dönük beslenen ses (1.5 sn). */
    private const val SPEECH_PREROLL = 24000
    private const val SPEECH_THRESHOLD = 0.3f
    /** Son konuşma tespitinden sonra Vosk'un açık kalma süresi. */
    private const val SPEECH_HOLD_MS = 2500L
    private val SPEECH_LABELS = setOf(
      "speech", "male speech, man speaking", "female speech, woman speaking",
      "child speech, kid speaking", "conversation", "narration, monologue", "shout", "yell",
    )

    private const val BATTERY_CHECK_MS = 30_000L

    @Volatile
    var running = false
      private set

    @Volatile
    private var instance: SeslenListenerService? = null

    fun start(ctx: Context) {
      ContextCompat.startForegroundService(ctx, Intent(ctx, SeslenListenerService::class.java))
    }

    fun stop(ctx: Context) {
      ctx.stopService(Intent(ctx, SeslenListenerService::class.java))
    }

    /** Ayarlar ya da özel sesler değiştiğinde çağrılır; dinleme döngüsü bir sonraki adımda yeniden yükler. */
    fun reload() {
      instance?.dirty = true
    }

    fun hasMicPermission(ctx: Context) =
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    fun dbfs(samples: FloatArray, from: Int = 0, to: Int = samples.size): Float {
      var sum = 0.0
      for (i in from until to) sum += samples[i] * samples[i]
      val rms = sqrt(sum / max(1, to - from))
      return if (rms <= 1e-9) -120f else (20 * log10(rms)).toFloat()
    }

    @SuppressLint("MissingPermission")
    fun newAudioRecord(): AudioRecord {
      val min = AudioRecord.getMinBufferSize(
        YamnetClassifier.SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT,
      )
      return AudioRecord(
        MediaRecorder.AudioSource.MIC,
        YamnetClassifier.SAMPLE_RATE,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        max(min, CHUNK * 2 * 4),
      )
    }

    /**
     * Özel ses kaydı: [seconds] sn boyunca dinler, en yüksek sesli pencerelerin YAMNet skor
     * vektörlerinin ortalamasını "parmak izi" olarak döndürür. Ses çok kısıksa null döner.
     * Servis çalışmıyorken çağrılmalıdır (mikrofon tek kaynaktan okunur).
     */
    /** Mikrofondan [seconds] sn ham ses kaydeder (servis çalışmıyorken). */
    fun recordPcm(seconds: Int): ShortArray {
      val total = YamnetClassifier.SAMPLE_RATE * seconds
      val pcm = ShortArray(total)
      val rec = newAudioRecord()
      try {
        rec.startRecording()
        var read = 0
        while (read < total) {
          val n = rec.read(pcm, read, minOf(CHUNK, total - read))
          if (n <= 0) break
          read += n
        }
      } finally {
        runCatching { rec.stop() }
        rec.release()
      }
      return pcm
    }

    fun recordFingerprint(ctx: Context, seconds: Int): FloatArray? {
      val pcm = recordPcm(seconds)
      val total = pcm.size
      val audio = FloatArray(total) { pcm[it] / 32768f }
      val windows = mutableListOf<Pair<Float, Int>>() // (dB, başlangıç)
      var start = 0
      while (start + YamnetClassifier.WINDOW <= total) {
        windows += dbfs(audio, start, start + YamnetClassifier.WINDOW) to start
        start += YamnetClassifier.SAMPLE_RATE / 4
      }
      val loudest = windows.sortedByDescending { it.first }.take(3)
      if (loudest.isEmpty() || loudest.first().first < -55f) return null
      return YamnetClassifier(ctx).use { yam ->
        var sum: FloatArray? = null
        loudest.forEach { (_, s) ->
          val v = yam.classify(audio.copyOfRange(s, s + YamnetClassifier.WINDOW))
          sum = sum?.also { acc -> for (i in acc.indices) acc[i] += v.getOrElse(i) { 0f } } ?: v.copyOf()
        }
        sum?.let { normalize(it) }
      }
    }

    fun normalize(v: FloatArray): FloatArray {
      var n = 0.0
      v.forEach { n += it * it }
      val len = sqrt(n).toFloat()
      return if (len == 0f) v else FloatArray(v.size) { v[it] / len }
    }

    fun cosine(a: FloatArray, b: FloatArray): Float {
      val n = minOf(a.size, b.size)
      var dot = 0f
      var na = 0f
      var nb = 0f
      for (i in 0 until n) {
        dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]
      }
      return if (na == 0f || nb == 0f) 0f else dot / (sqrt(na) * sqrt(nb))
    }
  }

  @Volatile
  private var dirty = true

  @Volatile
  private var stopRequested = false
  private var worker: Thread? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private lateinit var alerts: AlertDispatcher

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    alerts = AlertDispatcher(this)
    createServiceChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      ServiceCompat.startForeground(
        this, SERVICE_NOTIFICATION, serviceNotification(),
        if (Build.VERSION.SDK_INT >= 30) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0,
      )
    } catch (e: Exception) {
      // Android 14+: mikrofon servisi yalnızca uygulama ön plandayken başlatılabilir.
      Log.w(TAG, "startForeground başarısız", e)
      SeslenBus.state(false, "Dinleme başlatılamadı: ${e.message}")
      stopSelf()
      return START_NOT_STICKY
    }
    if (!hasMicPermission(this)) {
      SeslenBus.state(false, "Mikrofon izni verilmedi")
      stopSelf()
      return START_NOT_STICKY
    }
    if (worker == null) {
      stopRequested = false
      wakeLock = getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Seslen:listen")
        .apply { setReferenceCounted(false); acquire() }
      worker = Thread(::listenLoop, "seslen-listener").apply { start() }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    stopRequested = true
    worker?.join(1500)
    worker = null
    wakeLock?.takeIf { it.isHeld }?.release()
    // Dinleme kapatılırsa açık kalan uyarı da sussun
    AlertDispatcher.dismiss(this)
    alerts.release()
    instance = null
    running = false
    SeslenBus.state(false)
    super.onDestroy()
  }

  // ---------------------------------------------------------------------------------------------

  private fun listenLoop() {
    var yam: YamnetClassifier? = null
    var spotter: NameSpotter? = null
    var spotterKey = ""
    var record: AudioRecord? = null
    try {
      yam = YamnetClassifier(this)
      record = newAudioRecord()
      if (record.state != AudioRecord.STATE_INITIALIZED) error("Mikrofon açılamadı")
      record.startRecording()
      running = true
      SeslenBus.state(true)

      var config = SeslenStore.config(this)
      var custom = SeslenStore.customSounds(this)
      val pcm = ShortArray(CHUNK)
      val window = FloatArray(YamnetClassifier.WINDOW)
      var filled = 0
      var sinceLast = 0
      val lastAlert = HashMap<String, Long>()
      val resolver = CategoryResolver()
      val selfGuard = SelfPlaybackGuard(this)
      var selfMuted = false

      // İsim algılama için son 1.5 sn'lik ham ses: konuşma YAMNet ile fark edildiğinde
      // Vosk'a geriye dönük beslenir, böylece ismin başı kaçmaz.
      val speechRing = ShortArray(SPEECH_PREROLL)
      var ringPos = 0
      var speechUntil = 0L
      var speechActive = false

      // Uyarlanabilir hız: dikkat çekici bir şey olmadıkça saniyede 1 analiz.
      var lastNotable = 0L

      // Pil tasarrufu
      var saver = false
      var lastBatteryCheck = 0L

      while (!stopRequested) {
        val now = System.currentTimeMillis()

        if (dirty) {
          dirty = false
          config = SeslenStore.config(this)
          custom = SeslenStore.customSounds(this)
          lastBatteryCheck = 0L // ayar değiştiyse pil durumunu hemen yeniden değerlendir
          val modelPath = VoskModelManager.modelDir(this)
          val key = if (config.nameDetection && modelPath != null && config.names.isNotEmpty()) {
            modelPath + "|" + config.names.joinToString(",") + "|" + config.nameAliases
          } else ""
          if (key != spotterKey) {
            spotter?.close()
            spotter = null
            spotterKey = key
            speechActive = false
            if (key.isNotEmpty()) {
              spotter = runCatching { NameSpotter(modelPath!!, config.names, config.nameAliases) }
                .onSuccess { s -> Log.i(TAG, "İsim planı: " + s.plans.joinToString { "${it.name}→${it.phrase} ${it.aliases}" }) }
                .onFailure {
                  Log.w(TAG, "Vosk yüklenemedi", it)
                  SeslenBus.state(true, "İsim algılama modeli yüklenemedi: ${it.message}")
                }
                .getOrNull()
            }
          }
        }

        if (now - lastBatteryCheck > BATTERY_CHECK_MS) {
          lastBatteryCheck = now
          val next = shouldSave(config, saver)
          if (next != saver) {
            saver = next
            Log.i(TAG, "Pil tasarrufu: $saver")
            updateServiceNotification(saver)
            SeslenBus.power(JSONObject().put("saver", saver).put("level", batteryLevel()))
          }
        }

        val n = record.read(pcm, 0, CHUNK)
        if (n <= 0) continue

        // Kaydırmalı pencere
        System.arraycopy(window, n, window, 0, window.size - n)
        for (i in 0 until n) window[window.size - n + i] = pcm[i] / 32768f
        filled = minOf(window.size, filled + n)
        sinceLast += n

        // --- Telefonun kendi sesi: Reels/video hoparlörden çalarken algılama duraklar ---
        val muted = config.ignoreSelfPlayback && selfGuard.isSelfPlaying(now)
        if (muted != selfMuted) {
          selfMuted = muted
          Log.i(TAG, if (muted) "Telefon medya çalıyor: algılama duraklatıldı" else "Medya bitti: algılama sürüyor")
          if (muted && speechActive) {
            speechActive = false
            spotter?.flush() // videodaki yarım cümleyi at
          }
        }

        // --- İsim algılama: Vosk yalnızca YAMNet konuşma duyduğunda çalışır ---
        val sp = spotter
        val nameOn = sp != null && !saver && !muted && config.isEnabled(SoundCategory.NAME)
        if (nameOn) {
          for (i in 0 until n) {
            speechRing[ringPos] = pcm[i]
            ringPos = (ringPos + 1) % speechRing.size
          }
          if (speechActive) {
            if (now > speechUntil) {
              speechActive = false
              // Konuşma bitti: son cümleyi sonuçlandır
              sp!!.flush()?.let { name -> fireName(name, now, config, lastAlert) }
            } else {
              sp!!.accept(pcm, n)?.let { name -> fireName(name, now, config, lastAlert) }
            }
          }
        }

        val hop = if (saver || now - lastNotable > NOTABLE_HOLD_MS) HOP_SLOW else HOP_FAST
        if (filled < window.size || sinceLast < hop) continue
        sinceLast = 0

        val db = dbfs(window)
        if (db < config.minDb) {
          if (SeslenBus.uiVisible) SeslenBus.level(JSONObject().put("db", db.toDouble()).put("top", JSONArray()).put("selfPlaying", muted))
          continue
        }

        val scores = yam.classify(window)
        if (scores.isEmpty()) continue
        val labels = yam.labels
        if (SeslenBus.uiVisible) emitLevel(db, scores, labels, muted)
        if (muted) continue

        // --- Konuşma var mı? (isim algılamayı uyandırır) ---
        if (nameOn) {
          var speech = 0f
          for (i in scores.indices) {
            if (i < labels.size && labels[i] in SPEECH_LABELS && scores[i] > speech) speech = scores[i]
          }
          if (speech >= SPEECH_THRESHOLD) {
            lastNotable = now
            speechUntil = now + SPEECH_HOLD_MS
            if (!speechActive) {
              speechActive = true
              // Son 1.5 sn'yi sırasıyla besle (mevcut parça dahil)
              val ordered = ShortArray(speechRing.size)
              val tail = speechRing.size - ringPos
              System.arraycopy(speechRing, ringPos, ordered, 0, tail)
              System.arraycopy(speechRing, 0, ordered, tail, ringPos)
              sp!!.accept(ordered, ordered.size)?.let { name -> fireName(name, now, config, lastAlert) }
            }
          }
        }

        // --- Çevresel ses kategorileri ---
        val alertConfig = if (saver) config.copy(flash = false) else config
        val best = HashMap<SoundCategory, Pair<String, Float>>()
        for (c in SoundCategory.classified) {
          var score = 0f
          var label = ""
          for (i in scores.indices) {
            if (scores[i] > score && i < labels.size && labels[i] in c.labels) {
              score = scores[i]; label = labels[i]
            }
          }
          best[c] = label to score
          if (config.isEnabled(c) && score >= config.threshold * NOTABLE_FACTOR) lastNotable = now
        }
        for (hit in resolver.resolve(best, config.threshold, now)) {
          val c = hit.category
          if (!config.isEnabled(c) || (saver && !c.danger)) continue
          fire(Detection(c, hit.label.replaceFirstChar { it.titlecase() }, hit.score, now), c.id, alertConfig, lastAlert)
        }

        // --- Özel sesler (kullanıcının kaydettiği) ---
        if (!saver && custom.isNotEmpty() && config.isEnabled(SoundCategory.CUSTOM)) {
          val norm = normalize(scores.copyOf())
          for (s in custom) {
            val sim = cosine(norm, s.vector)
            if (sim >= config.customThreshold - 0.1f) lastNotable = now
            if (sim >= config.customThreshold) {
              fire(Detection(SoundCategory.CUSTOM, s.name, sim, now), "custom:" + s.id, config, lastAlert)
            }
          }
        }
      }
    } catch (e: Throwable) {
      Log.e(TAG, "Dinleme hatası", e)
      SeslenBus.state(false, e.message ?: e.javaClass.simpleName)
    } finally {
      running = false
      runCatching { record?.stop() }
      record?.release()
      yam?.close()
      spotter?.close()
      SeslenBus.power(JSONObject().put("saver", false))
      if (!stopRequested) stopSelf()
    }
  }

  private fun fireName(name: String, now: Long, config: SeslenConfig, lastAlert: MutableMap<String, Long>) {
    fire(Detection(SoundCategory.NAME, name.replaceFirstChar { it.titlecase() }, 1f, now), "name", config, lastAlert)
  }

  private fun batteryLevel(): Int =
    getSystemService(BatteryManager::class.java).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)

  /** Tasarruf modu: pil eşiğin altında ve şarjda değilse. Çıkış için 5 puanlık tampon (gidip gelmesin). */
  private fun shouldSave(config: SeslenConfig, current: Boolean): Boolean {
    if (!config.batterySaver) return false
    val bm = getSystemService(BatteryManager::class.java)
    if (bm.isCharging) return false
    val level = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
    if (level <= 0) return false
    return if (current) level <= config.lowBatteryLevel + 5 else level <= config.lowBatteryLevel
  }

  private fun fire(d: Detection, key: String, config: SeslenConfig, lastAlert: MutableMap<String, Long>) {
    val prev = lastAlert[key] ?: 0L
    if (d.timestamp - prev < config.cooldownMs) return
    lastAlert[key] = d.timestamp
    Log.i(TAG, "Algılandı: ${d.category.id} ${d.label} ${d.score}")
    SeslenStore.addHistory(this, d)
    alerts.alert(d, config)
    SeslenBus.detection(d.toJson())
  }

  private fun emitLevel(db: Float, scores: FloatArray, labels: Array<String>, selfPlaying: Boolean) {
    val top = scores.indices.sortedByDescending { scores[it] }.take(3)
    val arr = JSONArray()
    top.forEach {
      arr.put(JSONObject().put("label", labels.getOrElse(it) { "?" }).put("score", scores[it].toDouble()))
    }
    SeslenBus.level(JSONObject().put("db", db.toDouble()).put("top", arr).put("selfPlaying", selfPlaying))
  }

  // ---------------------------------------------------------------------------------------------

  private fun createServiceChannel() {
    val nm = getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(SERVICE_CHANNEL) == null) {
      nm.createNotificationChannel(
        NotificationChannel(SERVICE_CHANNEL, "Dinleme durumu", NotificationManager.IMPORTANCE_LOW).apply {
          description = "Seslen arka planda dinlerken gösterilir"
          setShowBadge(false)
        },
      )
    }
  }

  private fun updateServiceNotification(saver: Boolean) {
    runCatching {
      getSystemService(NotificationManager::class.java).notify(SERVICE_NOTIFICATION, serviceNotification(saver))
    }
  }

  private fun serviceNotification(saver: Boolean = false): Notification {
    val open = PendingIntent.getActivity(
      this, 0, Intent(this, MainActivity::class.java),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val stop = PendingIntent.getService(
      this, 1, Intent(this, SeslenListenerService::class.java).setAction(ACTION_STOP),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    return NotificationCompat.Builder(this, SERVICE_CHANNEL)
      .setSmallIcon(R.drawable.ic_stat_seslen)
      .setContentTitle(if (saver) "Seslen dinliyor · pil tasarrufu" else "Seslen dinliyor")
      .setContentText(
        if (saver) "Pil az: yalnızca korna, siren, alarm ve cam kırılması dinleniyor"
        else "Çevrenizdeki sesler sizin için takip ediliyor",
      )
      .setOngoing(true)
      .setContentIntent(open)
      .addAction(0, "Durdur", stop)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .build()
  }
}
