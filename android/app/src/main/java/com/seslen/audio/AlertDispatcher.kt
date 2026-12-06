package com.seslen.audio

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioAttributes
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import com.seslen.R
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Bir ses algılandığında titreşim, flaş, tam ekran ve (saate yansıyan) bildirim uyarılarını üretir.
 *
 * Uyarı, kullanıcı "TAMAM"a basana kadar sürer: titreşim deseni tekrarlanır ve flaş aralıklarla
 * yanıp söner. Pil ve rahatsızlık için en fazla [MAX_ALERT_MS] sonra kendiliğinden durur.
 */
class AlertDispatcher(context: Context) {
  companion object {
    private const val TAG = "Seslen"

    // Kanal ayarları oluşturulduktan sonra değiştirilemediği için yeni kimlik: telefonun kendi
    // kanal titreşimi kapalı, desenleri biz çalıyoruz (aksi halde iki titreşim üst üste biniyordu).
    const val ALERT_CHANNEL = "seslen_alerts_v2"
    private const val OLD_ALERT_CHANNEL = "seslen_alerts"
    const val ALERT_NOTIFICATION = 2000
    const val ACTION_DISMISS = "com.seslen.DISMISS_ALERT"

    /** Kullanıcı yanıt vermezse uyarının (titreşim + flaş) kendiliğinden duracağı süre. */
    private const val MAX_ALERT_MS = 60_000L
    /** Desen tekrarları arasındaki sessiz ara. */
    private const val REPEAT_GAP_MS = 1200L
    private const val FLASH_EVERY_MS = 4000L

    private val main = Handler(Looper.getMainLooper())

    /** Şu an kullanıcının onayını bekleyen uyarı var mı? */
    @Volatile
    var active = false
      private set

    /** Ekran üstünde gösterme izni: uygulama arka plandayken tam ekran uyarıyı doğrudan açabilmek için. */
    fun canDrawOverlays(ctx: Context) = Settings.canDrawOverlays(ctx)

    /**
     * Titreşimi başlatan Vibrator örneği. Android bir titreşimi yalnızca onu başlatan örnek
     * (aynı bağlayıcı belirteci) üzerinden iptal eder; başka bir Context'ten alınan Vibrator'ın
     * cancel() çağrısı sessizce yok sayılır. Bu yüzden iptal her zaman bu örnekle yapılır.
     */
    @Volatile
    private var activeVibrator: Vibrator? = null

    private fun stopVibration(ctx: Context) {
      activeVibrator?.cancel()
      activeVibrator = null
      vibrator(ctx).cancel()
    }

    /** "TAMAM": titreşimi ve flaşı durdurur, bildirimi kaldırır. */
    fun dismiss(ctx: Context) {
      active = false
      main.removeCallbacksAndMessages(null)
      stopVibration(ctx)
      torchOff(ctx)
      ctx.getSystemService(NotificationManager::class.java)?.cancel(ALERT_NOTIFICATION)
      ctx.sendBroadcast(Intent(AlertActivity.ACTION_CLOSE).setPackage(ctx.packageName))
    }

    /** Her zaman uygulama bağlamından: böylece aynı Vibrator (ve aynı belirteç) kullanılır. */
    private fun vibrator(ctx: Context): Vibrator =
      if (Build.VERSION.SDK_INT >= 31) {
        ctx.applicationContext.getSystemService(VibratorManager::class.java).defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        ctx.applicationContext.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
      }

    private fun torchCamera(ctx: Context): String? = runCatching {
      val cm = ctx.getSystemService(CameraManager::class.java)
      cm.cameraIdList.firstOrNull { id ->
        val ch = cm.getCameraCharacteristics(id)
        ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true &&
          ch.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
      }
    }.getOrNull()

    private fun torchOff(ctx: Context) {
      val id = torchCamera(ctx) ?: return
      runCatching { ctx.getSystemService(CameraManager::class.java).setTorchMode(id, false) }
    }
  }

  private val context = context.applicationContext
  private val notifications = this.context.getSystemService(NotificationManager::class.java)
  private val torchCameraId: String? by lazy { torchCamera(this.context) }

  init {
    ensureChannel(this.context)
  }

  fun alert(d: Detection, config: SeslenConfig) {
    // Önceki uyarı hâlâ açıksa yenisi onun yerini alır
    main.removeCallbacksAndMessages(null)
    active = true

    if (config.vibrate) vibrateRepeating(d.category)
    if (config.flash) startFlashing(if (d.category.danger) 8 else 4)
    postNotification(d, config.fullScreen)
    if (config.fullScreen) openFullScreen(d)

    main.postDelayed({ if (active) stopEffects() }, MAX_ALERT_MS)
  }

  /** Süre dolunca titreşim/flaş durur ama ekran ve bildirim kullanıcı görene kadar kalır. */
  private fun stopEffects() {
    main.removeCallbacksAndMessages(null)
    stopVibration(context)
    torchOff(context)
  }

  // ---------- Titreşim ----------

  /** Kategorinin desenini, araya kısa bir sessizlik koyarak TAMAM'a basılana kadar tekrarlar. */
  private fun vibrateRepeating(c: SoundCategory) {
    stopVibration(context)
    val v = vibrator(context)
    if (!v.hasVibrator()) return
    activeVibrator = v
    val timings = c.vibration + REPEAT_GAP_MS
    val amps = c.amplitudes + 0
    val effect = if (v.hasAmplitudeControl()) {
      VibrationEffect.createWaveform(timings, amps, 0)
    } else {
      VibrationEffect.createWaveform(timings, 0)
    }
    // ALARM kullanımı, sessiz/rahatsız etme modunda da titreşimin hissedilmesini sağlar.
    if (Build.VERSION.SDK_INT >= 33) {
      v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
    } else {
      @Suppress("DEPRECATION")
      v.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
    }
  }

  // ---------- Kamera flaşı ----------

  private fun startFlashing(blinks: Int) {
    val id = torchCameraId ?: return
    val cm = context.getSystemService(CameraManager::class.java)
    val interval = 120L
    val burst = object : Runnable {
      override fun run() {
        if (!active) return
        for (i in 0 until blinks * 2) {
          main.postDelayed({ runCatching { cm.setTorchMode(id, i % 2 == 0) } }, i * interval)
        }
        main.postDelayed({ runCatching { cm.setTorchMode(id, false) } }, blinks * 2 * interval)
        main.postDelayed(this, FLASH_EVERY_MS)
      }
    }
    main.post(burst)
  }

  // ---------- Tam ekran ----------

  /**
   * Ekran açık ya da kapalı, kilitli ya da değil: uyarıyı doğrudan tam ekran açar.
   * Android, arka plandan ekran açmayı yalnızca "diğer uygulamaların üzerinde göster" izniyle
   * kesin olarak izin verir; izin yoksa bildirimin tam ekran niyeti (full-screen intent) devreye girer
   * (bu da telefon kullanılırken yalnızca üstte küçük bir bildirim gösterir).
   */
  private fun openFullScreen(d: Detection) {
    if (!canDrawOverlays(context) && !SeslenBus.uiVisible) return
    runCatching { context.startActivity(AlertActivity.intent(context, d)) }
      .onFailure { Log.w(TAG, "Tam ekran uyarı açılamadı", it) }
  }

  // ---------- Bildirim (Wear OS saate de yansır) ----------

  private fun postNotification(d: Detection, fullScreen: Boolean) {
    val time = SimpleDateFormat("HH:mm:ss", Locale.forLanguageTag("tr")).format(Date(d.timestamp))
    val open = PendingIntent.getActivity(
      context, ALERT_NOTIFICATION, AlertActivity.intent(context, d),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val ok = PendingIntent.getBroadcast(
      context, ALERT_NOTIFICATION + 1,
      Intent(context, DismissReceiver::class.java).setAction(ACTION_DISMISS),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val title = AlertActivity.titleFor(d.category, d.label)
    val text = when (d.category) {
      SoundCategory.NAME -> "“${d.label}” diye seslenildi · $time"
      SoundCategory.CUSTOM -> time
      else -> "$time · ${d.label}"
    }
    val builder = NotificationCompat.Builder(context, ALERT_CHANNEL)
      .setSmallIcon(AlertActivity.iconFor(d.category))
      .setContentTitle(title)
      .setContentText(text)
      .setColor(d.category.color)
      .setColorized(true)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setContentIntent(open)
      .setDeleteIntent(ok)
      .addAction(0, "TAMAM", ok)
      .extend(NotificationCompat.WearableExtender())
    if (fullScreen) builder.setFullScreenIntent(open, true)
    runCatching { notifications.notify(ALERT_NOTIFICATION, builder.build()) }
  }

  private fun ensureChannel(ctx: Context) {
    val nm = ctx.getSystemService(NotificationManager::class.java)
    nm.deleteNotificationChannel(OLD_ALERT_CHANNEL)
    if (nm.getNotificationChannel(ALERT_CHANNEL) != null) return
    val ch = NotificationChannel(ALERT_CHANNEL, "Ses uyarıları", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "Algılanan sesler için uyarılar"
      enableVibration(false)
      setSound(null, null)
      enableLights(true)
      lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
      setBypassDnd(true)
    }
    nm.createNotificationChannel(ch)
  }

  fun release() {
    if (!active) torchOff(context)
  }
}

/** Bildirimdeki "TAMAM" düğmesi ya da bildirimin kaydırılarak kapatılması. */
class DismissReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    AlertDispatcher.dismiss(context)
  }
}

internal fun Intent.putDetection(d: Detection): Intent = apply {
  putExtra("category", d.category.id)
  putExtra("label", d.label)
  putExtra("score", d.score)
  putExtra("timestamp", d.timestamp)
}
