package com.seslen

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.seslen.audio.AlertDispatcher
import com.seslen.audio.CustomSound
import com.seslen.audio.Detection
import com.seslen.audio.NameSpotter
import com.seslen.audio.SeslenBus
import com.seslen.audio.SeslenConfig
import com.seslen.audio.SeslenListenerService
import com.seslen.audio.SeslenStore
import com.seslen.audio.SoundCategory
import com.seslen.audio.VoskModelManager
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import kotlin.concurrent.thread

/**
 * React Native köprüsü. Veriler JSON metni olarak taşınır; JS tarafı `src/native/Seslen.ts`'de tiplenir.
 */
class SeslenModule(private val ctx: ReactApplicationContext) :
  ReactContextBaseJavaModule(ctx), SeslenBus.Listener, LifecycleEventListener {
  override fun getName() = "Seslen"

  private var listenerCount = 0

  init {
    SeslenBus.add(this)
    ctx.addLifecycleEventListener(this)
  }

  // Uygulama ekranı görünmüyorken servis canlı seviye verisi üretmez (pil tasarrufu).
  override fun onHostResume() {
    SeslenBus.uiVisible = true
  }

  override fun onHostPause() {
    SeslenBus.uiVisible = false
  }

  override fun onHostDestroy() {
    SeslenBus.uiVisible = false
  }

  override fun invalidate() {
    SeslenBus.uiVisible = false
    ctx.removeLifecycleEventListener(this)
    SeslenBus.remove(this)
    super.invalidate()
  }

  private fun emit(event: String, payload: String) {
    if (listenerCount == 0 || !ctx.hasActiveReactInstance()) return
    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(event, payload)
  }

  override fun onDetection(detection: JSONObject) = emit("SeslenDetection", detection.toString())
  override fun onLevel(level: JSONObject) = emit("SeslenLevel", level.toString())
  override fun onStateChanged(running: Boolean, error: String?) =
    emit("SeslenState", JSONObject().put("running", running).put("error", error ?: JSONObject.NULL).toString())
  override fun onModelProgress(progress: JSONObject) = emit("SeslenModel", progress.toString())
  override fun onPower(power: JSONObject) = emit("SeslenPower", power.toString())

  @ReactMethod
  fun addListener(@Suppress("UNUSED_PARAMETER") event: String) {
    listenerCount++
  }

  @ReactMethod
  fun removeListeners(count: Double) {
    listenerCount = maxOf(0, listenerCount - count.toInt())
  }

  // ---------- Dinleme ----------

  @ReactMethod
  fun start(promise: Promise) {
    if (!SeslenListenerService.hasMicPermission(ctx)) {
      promise.reject("E_PERMISSION", "Mikrofon izni gerekli")
      return
    }
    SeslenListenerService.start(ctx)
    promise.resolve(true)
  }

  @ReactMethod
  fun stop(promise: Promise) {
    SeslenListenerService.stop(ctx)
    promise.resolve(true)
  }

  @ReactMethod
  fun isRunning(promise: Promise) = promise.resolve(SeslenListenerService.running)

  /** {"saver": bool, "level"?: int} — pil tasarruf modu şu an açık mı. */
  @ReactMethod
  fun getPowerState(promise: Promise) = promise.resolve(SeslenBus.lastPower.toString())

  // ---------- Ayarlar ----------

  @ReactMethod
  fun getConfig(promise: Promise) = promise.resolve(SeslenStore.config(ctx).toJson().toString())

  @ReactMethod
  fun setConfig(json: String, promise: Promise) {
    try {
      val cfg = SeslenConfig.fromJson(JSONObject(json))
      SeslenStore.saveConfig(ctx, cfg)
      SeslenListenerService.reload()
      promise.resolve(cfg.toJson().toString())
    } catch (e: Exception) {
      promise.reject("E_CONFIG", e)
    }
  }

  @ReactMethod
  fun getCategories(promise: Promise) {
    val arr = JSONArray()
    SoundCategory.entries.forEach {
      arr.put(
        JSONObject()
          .put("id", it.id).put("title", it.title).put("emoji", it.emoji)
          .put("color", String.format("#%06X", 0xFFFFFF and it.color))
          .put("danger", it.danger)
          .put("vibration", JSONArray().apply { it.vibration.forEach { ms -> put(ms) } }),
      )
    }
    promise.resolve(arr.toString())
  }

  // ---------- Geçmiş ----------

  @ReactMethod
  fun getHistory(promise: Promise) = promise.resolve(SeslenStore.history(ctx).toString())

  @ReactMethod
  fun clearHistory(promise: Promise) {
    SeslenStore.clearHistory(ctx)
    promise.resolve(true)
  }

  // ---------- Uyarı testi ----------

  @ReactMethod
  fun testAlert(categoryId: String, promise: Promise) {
    val c = SoundCategory.fromId(categoryId) ?: SoundCategory.DOOR
    val d = Detection(c, if (c == SoundCategory.CUSTOM) "Test sesi" else "Test", 1f, System.currentTimeMillis())
    val dispatcher = AlertDispatcher(ctx)
    dispatcher.alert(d, SeslenStore.config(ctx))
    promise.resolve(true)
  }

  // ---------- Özel sesler ----------

  @ReactMethod
  fun getCustomSounds(promise: Promise) {
    val arr = JSONArray()
    SeslenStore.customSounds(ctx).forEach { arr.put(it.toJson(includeVector = false)) }
    promise.resolve(arr.toString())
  }

  /** Servisi geçici olarak durdurur, [seconds] sn kayıt alır, parmak izini kaydeder. */
  @ReactMethod
  fun recordCustomSound(name: String, seconds: Double, promise: Promise) {
    if (!SeslenListenerService.hasMicPermission(ctx)) {
      promise.reject("E_PERMISSION", "Mikrofon izni gerekli")
      return
    }
    val wasRunning = SeslenListenerService.running
    thread(name = "seslen-fingerprint") {
      try {
        if (wasRunning) {
          SeslenListenerService.stop(ctx)
          var waited = 0
          while (SeslenListenerService.running && waited < 3000) {
            Thread.sleep(50); waited += 50
          }
        }
        val vec = SeslenListenerService.recordFingerprint(ctx, seconds.toInt().coerceIn(2, 10))
        if (vec == null) {
          promise.reject("E_QUIET", "Ses çok kısık algılandı. Sesi kaynağına daha yakın kaydedin.")
        } else {
          val sound = CustomSound(UUID.randomUUID().toString(), name.trim().ifEmpty { "Özel ses" }, vec, System.currentTimeMillis())
          SeslenStore.saveCustomSounds(ctx, SeslenStore.customSounds(ctx) + sound)
          promise.resolve(sound.toJson(includeVector = false).toString())
        }
      } catch (e: Exception) {
        promise.reject("E_RECORD", e)
      } finally {
        if (wasRunning) SeslenListenerService.start(ctx)
        else SeslenListenerService.reload()
      }
    }
  }

  @ReactMethod
  fun deleteCustomSound(id: String, promise: Promise) {
    SeslenStore.saveCustomSounds(ctx, SeslenStore.customSounds(ctx).filterNot { it.id == id })
    SeslenListenerService.reload()
    promise.resolve(true)
  }

  // ---------- İsim modeli (Vosk) ----------

  @ReactMethod
  fun getNameModelStatus(promise: Promise) {
    val state = when {
      VoskModelManager.downloading -> "downloading"
      VoskModelManager.isReady(ctx) -> "ready"
      else -> "missing"
    }
    promise.resolve(state)
  }

  @ReactMethod
  fun downloadNameModel(promise: Promise) {
    thread(name = "seslen-vosk-download") {
      VoskModelManager.download(ctx)
      SeslenListenerService.reload()
    }
    promise.resolve(true)
  }

  /**
   * İsimlerin modelde tanınıp tanınamayacağını kontrol eder.
   * Dönüş: [{"name": "Oğuzhan", "phrase": "oğuz han" | null}]
   */
  @ReactMethod
  fun checkNames(namesJson: String, promise: Promise) {
    val dir = VoskModelManager.modelDir(ctx)
    if (dir == null) {
      promise.reject("E_MODEL", "Model indirilmemiş")
      return
    }
    thread(name = "seslen-name-check") {
      try {
        val arr = JSONArray(namesJson)
        val names = (0 until arr.length()).map { arr.getString(it) }
        val out = JSONArray()
        NameSpotter.check(dir, names, SeslenStore.config(ctx).nameAliases).forEach {
          out.put(
            JSONObject().put("name", it.name).put("phrase", it.phrase ?: JSONObject.NULL)
              .put("aliases", JSONArray(it.aliases)),
          )
        }
        promise.resolve(out.toString())
      } catch (e: Throwable) {
        promise.reject("E_CHECK", e.message, e)
      }
    }
  }

  /**
   * "İsmimi öğret": dinlemeyi kısa süre duraklatır, [seconds] sn kayıt alır ve modelin duyduğu
   * kelimeleri döndürür: [{"word": "olsan", "conf": 0.63}]. Kaydedilen ses saklanmaz.
   */
  @ReactMethod
  fun listenForName(seconds: Double, promise: Promise) {
    val dir = VoskModelManager.modelDir(ctx)
    if (dir == null) {
      promise.reject("E_MODEL", "Model indirilmemiş")
      return
    }
    if (!SeslenListenerService.hasMicPermission(ctx)) {
      promise.reject("E_PERMISSION", "Mikrofon izni gerekli")
      return
    }
    val wasRunning = SeslenListenerService.running
    thread(name = "seslen-teach-name") {
      try {
        if (wasRunning) {
          SeslenListenerService.stop(ctx)
          var waited = 0
          while (SeslenListenerService.running && waited < 3000) {
            Thread.sleep(50); waited += 50
          }
        }
        val pcm = SeslenListenerService.recordPcm(seconds.toInt().coerceIn(2, 6))
        val out = JSONArray()
        NameSpotter.transcribe(dir, pcm).forEach {
          out.put(JSONObject().put("word", it.word).put("conf", it.conf))
        }
        promise.resolve(out.toString())
      } catch (e: Throwable) {
        promise.reject("E_TEACH", e.message, e)
      } finally {
        if (wasRunning) SeslenListenerService.start(ctx)
      }
    }
  }

  @ReactMethod
  fun deleteNameModel(promise: Promise) {
    VoskModelManager.delete(ctx)
    SeslenListenerService.reload()
    promise.resolve(true)
  }

  // ---------- Sistem ayarları kısayolları ----------

  @ReactMethod
  fun canUseFullScreenIntent(promise: Promise) {
    val nm = ctx.getSystemService(android.app.NotificationManager::class.java)
    promise.resolve(if (Build.VERSION.SDK_INT >= 34) nm.canUseFullScreenIntent() else true)
  }

  @ReactMethod
  fun openFullScreenIntentSettings() {
    val intent = if (Build.VERSION.SDK_INT >= 34) {
      Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${ctx.packageName}"))
    } else {
      Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName)
    }
    ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  /** Ekran üstünde gösterme izni: telefon kullanılırken de tam ekran uyarı için gerekli. */
  @ReactMethod
  fun canDrawOverlays(promise: Promise) = promise.resolve(AlertDispatcher.canDrawOverlays(ctx))

  @ReactMethod
  fun openOverlaySettings() {
    ctx.startActivity(
      Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${ctx.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
  }

  @ReactMethod
  fun openBatterySettings() {
    ctx.startActivity(
      Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
  }
}
